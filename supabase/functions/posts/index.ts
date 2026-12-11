// P1, P2 and P3: posting, and the team's review of held posts.
// "publish": checks the post's shape, saves it, runs the automated check, and either publishes it (copying its photos
//   from the private post-uploads bucket to the public post-media bucket) or holds it for the moderation queue.
// "held_photos": short lived links to a held post's photos, for the team member reviewing it.
// "review": a team member publishes or removes a held post, with a reason.
// Needs the ANTHROPIC_API_KEY secret. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { CHECK_MODEL, CHECK_SCHEMA, CHECK_SYSTEM, type CheckResult, postWords, readVerdict } from "./check.ts";
import { field, readPost, text, UUID } from "./request.ts";

// Web pages that may call this function. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const TRY_AGAIN = "That didn't work. Try again.";
const UPLOADS = "post-uploads";
const PUBLISHED = "post-media";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

// P3: Claude looks at the photos and words against RALE's community rules.
async function checkPost(photoUrls: string[], text: string): Promise<CheckResult> {
  const reply = await anthropic.beta.messages.create({
    model: CHECK_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low", format: { type: "json_schema", schema: CHECK_SCHEMA } },
    system: [{ type: "text", text: CHECK_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          ...photoUrls.map((url) => ({ type: "image" as const, source: { type: "url" as const, url } })),
          { type: "text" as const, text: postWords(text) },
        ],
      },
    ],
  });
  return readVerdict(reply);
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin || !WEB_ORIGINS.includes(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

// Copies every photo to the public bucket. Copying again is harmless, so a retry after a failure is safe.
async function copyPhotos(paths: string[]): Promise<void> {
  for (const path of paths) {
    const { error } = await admin.storage.from(UPLOADS).copy(path, path, { destinationBucket: PUBLISHED });
    if (error && !/already exists/i.test(error.message)) {
      throw error;
    }
  }
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to continue." }, 401);
  }
  const body: unknown = await request.json().catch(() => null);
  const action = field(body, "action");

  if (action === "held_photos" || action === "review") {
    const reportId = field(body, "report_id");
    if (typeof reportId !== "string" || !UUID.test(reportId)) {
      return json({ error: "Unknown request." }, 400);
    }
    const { data: photos, error: photosError } = await admin.rpc("held_post_photos", { p_report_id: reportId, p_moderator_id: auth.user.id });
    if (photosError) {
      return photosError.code === "42501" ? json({ error: photosError.message }, 403) : json({ error: TRY_AGAIN }, 500);
    }
    const paths = photos.map((photo) => photo.path);

    if (action === "held_photos") {
      const signed = paths.length ? await admin.storage.from(UPLOADS).createSignedUrls(paths, 3600) : { data: [], error: null };
      if (signed.error) {
        console.error("Signing held post photos failed", signed.error);
        return json({ error: TRY_AGAIN }, 500);
      }
      return json({ urls: signed.data.map((item) => item.signedUrl).filter(Boolean) });
    }

    const approve = field(body, "approve");
    const reason = text(field(body, "reason"), 1000);
    if (typeof approve !== "boolean") {
      return json({ error: "Unknown request." }, 400);
    }
    if (!reason) {
      return json({ error: "Give a reason. The author sees it." }, 400);
    }
    if (approve) {
      try {
        await copyPhotos(paths);
      } catch (copyError) {
        console.error("Copying approved post photos failed", reportId, copyError);
        return json({ error: TRY_AGAIN }, 500);
      }
    }
    const { error } = await admin.rpc("review_held_post", {
      p_report_id: reportId,
      p_moderator_id: auth.user.id,
      p_approve: approve,
      p_reason: reason,
    });
    if (error) {
      if (["42501", "22023"].includes(error.code)) {
        return json({ error: error.message }, error.code === "42501" ? 403 : 409);
      }
      console.error("Reviewing held post failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return json({ reviewed: true });
  }

  if (action !== "publish") {
    return json({ error: "Unknown request." }, 400);
  }
  const post = readPost(field(body, "post"), auth.user.id);
  if (typeof post === "string") {
    return json({ error: post }, 400);
  }

  const { data: postId, error: createError } = await admin.rpc("create_post", { p_author_id: auth.user.id, p_post: post });
  if (createError) {
    if (["42501", "22023", "23503"].includes(createError.code)) {
      const message = createError.code === "23503" ? "One of the photos or listings has gone. Try again." : createError.message;
      return json({ error: message }, 409);
    }
    console.error("Saving post failed", createError);
    return json({ error: TRY_AGAIN }, 500);
  }

  let verdict: CheckResult;
  try {
    const signed = post.photo_paths.length
      ? await admin.storage.from(UPLOADS).createSignedUrls(post.photo_paths, 600)
      : { data: [], error: null };
    if (signed.error || signed.data.some((item) => !item.signedUrl)) {
      throw signed.error ?? new Error("A photo is missing from post-uploads");
    }
    const words = [post.title, post.caption, post.body, ...post.sections.flatMap((section) => [section.heading, section.body])]
      .filter(Boolean)
      .join("\n\n");
    verdict = await checkPost(signed.data.map((item) => item.signedUrl ?? ""), words);
  } catch (checkError) {
    console.error("Automated check failed to run", postId, checkError);
    verdict = { allowed: false, reason: "The automated check couldn't run, so a person needs to look." };
  }

  if (!verdict.allowed) {
    const { error } = await admin.rpc("hold_post", { p_post_id: postId, p_note: verdict.reason });
    if (error) {
      console.error("Holding post failed", postId, error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return json({ outcome: "held", post_id: postId });
  }

  try {
    await copyPhotos(post.photo_paths);
  } catch (copyError) {
    console.error("Copying post photos failed", postId, copyError);
    await admin.rpc("hold_post", { p_post_id: postId, p_note: "Its photos didn't copy after passing the check." });
    return json({ outcome: "held", post_id: postId });
  }
  const { error: publishError } = await admin.rpc("publish_post", { p_post_id: postId });
  if (publishError) {
    console.error("Publishing post failed", postId, publishError);
    return json({ error: TRY_AGAIN }, 500);
  }
  return json({ outcome: "published", post_id: postId });
});
