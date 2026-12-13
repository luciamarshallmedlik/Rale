// P1 and P3: the last step of posting, shared by the posts function and mux-webhook. Runs the automated check on a
// saved post's photos (or its video's frames) and words, then publishes it, copying photos to the public bucket,
// or holds it for the moderation queue. A check that can't run holds the post (fail closed).
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { CHECK_MODEL, CHECK_SCHEMA, CHECK_SYSTEM, type CheckResult, postWords, readVerdict } from "../posts/check.ts";
import { videoFrameUrls } from "../posts/media.ts";

export const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const UPLOADS = "post-uploads";
const PUBLISHED = "post-media";

export type Outcome = "published" | "held";

async function checkPost(imageUrls: string[], text: string): Promise<CheckResult> {
  const reply = await anthropic.beta.messages.create({
    model: CHECK_MODEL,
    max_tokens: 2000,
    output_config: { effort: "low", format: { type: "json_schema", schema: CHECK_SCHEMA } },
    system: [{ type: "text", text: CHECK_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          ...imageUrls.map((url) => ({ type: "image" as const, source: { type: "url" as const, url } })),
          { type: "text" as const, text: postWords(text) },
        ],
      },
    ],
  });
  return readVerdict(reply);
}

// Copies every photo to the public bucket. Copying again is harmless, so a retry after a failure is safe.
export async function copyPhotos(paths: string[]): Promise<void> {
  for (const path of paths) {
    const { error } = await admin.storage.from(UPLOADS).copy(path, path, { destinationBucket: PUBLISHED });
    if (error && !/already exists/i.test(error.message)) {
      throw error;
    }
  }
}

/** Photo links for a post's private photos, or frames from its video; none for audio. */
export async function imagesToCheck(postId: string): Promise<{ urls: string[]; photoPaths: string[] }> {
  const [media, video] = await Promise.all([
    admin.from("post_media").select("path").eq("post_id", postId).order("position"),
    admin.from("post_videos").select("kind, playback_id, duration_seconds").eq("post_id", postId).maybeSingle(),
  ]);
  if (media.error || video.error) {
    throw media.error ?? video.error;
  }
  const photoPaths = media.data.map((row) => row.path);
  if (video.data?.kind === "video" && video.data.playback_id) {
    return { urls: videoFrameUrls(video.data.playback_id, Number(video.data.duration_seconds ?? 0)), photoPaths };
  }
  if (photoPaths.length === 0) {
    return { urls: [], photoPaths };
  }
  const signed = await admin.storage.from(UPLOADS).createSignedUrls(photoPaths, 600);
  if (signed.error || signed.data.some((item) => !item.signedUrl)) {
    throw signed.error ?? new Error("A photo is missing from post-uploads");
  }
  return { urls: signed.data.map((item) => item.signedUrl ?? ""), photoPaths };
}

async function wordsOf(postId: string): Promise<string> {
  const [post, sections] = await Promise.all([
    admin.from("posts").select("title, caption, body").eq("id", postId).single(),
    admin.from("guide_sections").select("heading, body").eq("post_id", postId).order("position"),
  ]);
  if (post.error || sections.error) {
    throw post.error ?? sections.error;
  }
  return [post.data.title, post.data.caption, post.data.body, ...sections.data.flatMap((section) => [section.heading, section.body])]
    .filter(Boolean)
    .join("\n\n");
}

export async function finishPost(postId: string): Promise<Outcome> {
  let verdict: CheckResult;
  let photoPaths: string[] = [];
  try {
    const images = await imagesToCheck(postId);
    photoPaths = images.photoPaths;
    verdict = await checkPost(images.urls, await wordsOf(postId));
  } catch (checkError) {
    console.error("Automated check failed to run", postId, checkError);
    verdict = { allowed: false, reason: "The automated check couldn't run, so a person needs to look." };
  }

  if (verdict.allowed) {
    try {
      await copyPhotos(photoPaths);
      const { error } = await admin.rpc("publish_post", { p_post_id: postId });
      if (error) {
        throw error;
      }
      return "published";
    } catch (publishError) {
      console.error("Publishing post failed", postId, publishError);
      verdict = { allowed: false, reason: "It passed the check, but publishing failed." };
    }
  }
  const { error } = await admin.rpc("hold_post", { p_post_id: postId, p_note: verdict.reason });
  if (error) {
    console.error("Holding post failed", postId, error);
    throw error;
  }
  return "held";
}
