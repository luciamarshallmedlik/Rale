// P1, P2 and P3: posting, and the team's review of held posts.
// "media_upload": an address at Mux to upload a video or audio file to (up to 10 a day).
// "publish": checks the post's shape and saves it. Photo, article and guide posts are then checked and published or
//   held straight away (finish-post.ts). Video and audio posts wait for mux-webhook to say the file is ready.
// "held_photos": short lived links to a held post's photos, for the team member reviewing it.
// "review": a team member publishes or removes a held post, with a reason.
// Needs the ANTHROPIC_API_KEY, MUX_TOKEN_ID and MUX_TOKEN_SECRET secrets. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { admin, copyPhotos, finishPost, imagesToCheck } from "../_shared/finish-post.ts";
import { field, readPost, text, UUID } from "./request.ts";

// Web pages that may call this function. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const TRY_AGAIN = "That didn't work. Try again.";
const MUX_UPLOADS = "https://api.mux.com/video/v1/uploads";
const DAILY_MEDIA_UPLOADS = 10;

// P1: asks Mux for an address the app uploads a video or audio file to, and remembers it as mine.
async function createMediaUpload(userId: string, kind: "video" | "audio", origin: string | null): Promise<{ id: string; url: string }> {
  const response = await fetch(MUX_UPLOADS, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${Deno.env.get("MUX_TOKEN_ID") ?? ""}:${Deno.env.get("MUX_TOKEN_SECRET") ?? ""}`)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      cors_origin: origin && WEB_ORIGINS.includes(origin) ? origin : "*",
      new_asset_settings: { playback_policies: ["public"], video_quality: "basic", max_resolution_tier: "1080p", passthrough: userId },
    }),
  });
  const reply: unknown = await response.json().catch(() => null);
  const data = field(reply, "data");
  const id = field(data, "id");
  const url = field(data, "url");
  if (!response.ok || typeof id !== "string" || typeof url !== "string") {
    throw new Error(`Mux upload failed: ${response.status} ${JSON.stringify(reply)}`);
  }
  const { error } = await admin.from("post_videos").insert({ upload_id: id, author_id: userId, kind });
  if (error) {
    throw error;
  }
  return { id, url };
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
      const postId = photos[0]?.post_id ?? (await admin.from("reports").select("post_id").eq("id", reportId).single()).data?.post_id;
      if (!postId) {
        return json({ urls: [] });
      }
      try {
        const images = await imagesToCheck(postId);
        return json({ urls: images.urls });
      } catch (signError) {
        console.error("Linking held post images failed", signError);
        return json({ error: TRY_AGAIN }, 500);
      }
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

  if (action === "media_upload") {
    const kind = field(body, "kind");
    if (kind !== "video" && kind !== "audio") {
      return json({ error: "Unknown request." }, 400);
    }
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await admin
      .from("post_videos")
      .select("upload_id", { count: "exact", head: true })
      .eq("author_id", auth.user.id)
      .gte("created_at", since);
    if (countError) {
      console.error("Counting uploads failed", countError);
      return json({ error: TRY_AGAIN }, 500);
    }
    if ((count ?? 0) >= DAILY_MEDIA_UPLOADS) {
      return json({ error: "You've uploaded 10 videos or audio files today. Try again tomorrow." }, 429);
    }
    try {
      const upload = await createMediaUpload(auth.user.id, kind, request.headers.get("Origin"));
      return json({ upload_id: upload.id, url: upload.url });
    } catch (uploadError) {
      console.error("Creating media upload failed", uploadError);
      return json({ error: TRY_AGAIN }, 500);
    }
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

  const { data: saved, error: statusError } = await admin.from("posts").select("status").eq("id", postId).single();
  if (statusError) {
    console.error("Reading new post failed", postId, statusError);
    return json({ error: TRY_AGAIN }, 500);
  }
  if (saved.status === "processing") {
    return json({ outcome: "processing", post_id: postId });
  }
  try {
    return json({ outcome: await finishPost(postId), post_id: postId });
  } catch {
    return json({ error: TRY_AGAIN }, 500);
  }
});
