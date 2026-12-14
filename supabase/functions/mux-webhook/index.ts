// P1: Mux tells us when an uploaded video or audio file is ready, or couldn't be used. A ready file's post is then
// checked and published or held (finish-post.ts); a failed one's post is held. The signature is checked first, and
// every step is safe to receive twice. We answer straight away and finish in the background, because Mux waits only
// 5 seconds. Needs the MUX_WEBHOOK_SECRET and ANTHROPIC_API_KEY secrets. Deployed with --no-verify-jwt: the
// signature is the check.
import { admin, finishPost } from "../_shared/finish-post.ts";
import { field } from "../posts/request.ts";
import { readSignatureHeader, SIGNATURE_TOLERANCE_SECONDS } from "../posts/media.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const secret = Deno.env.get("MUX_WEBHOOK_SECRET") ?? "";

async function hmacHex(message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < a.length; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

async function isFromMux(request: Request, body: string): Promise<boolean> {
  const header = readSignatureHeader(request.headers.get("mux-signature") ?? "");
  if (!secret || !header || Math.abs(Date.now() / 1000 - header.timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
    return false;
  }
  const expected = await hmacHex(`${header.timestamp}.${body}`);
  return header.signatures.some((signature) => sameText(signature, expected));
}

async function assetReady(asset: unknown): Promise<void> {
  const uploadId = field(asset, "upload_id");
  const assetId = field(asset, "id");
  const playbackIds = field(asset, "playback_ids");
  const playback = Array.isArray(playbackIds) ? playbackIds.find((item) => field(item, "policy") === "public") : undefined;
  const playbackId = field(playback, "id");
  const duration = Number(field(asset, "duration") ?? 0);
  if (typeof uploadId !== "string" || typeof assetId !== "string" || typeof playbackId !== "string") {
    console.error("A ready asset was missing its upload or playback id", assetId);
    return;
  }
  const { data: postId, error } = await admin.rpc("media_ready", {
    p_upload_id: uploadId,
    p_asset_id: assetId,
    p_playback_id: playbackId,
    p_duration: duration,
  });
  if (error) {
    throw error;
  }
  if (postId && (await finishPost(postId)) === "published") {
    const { error: notifyError } = await admin.rpc("notify_media_post_live", { p_post_id: postId });
    if (notifyError) {
      console.error("Telling the author their post is live failed", postId, notifyError);
    }
  }
}

async function assetFailed(asset: unknown): Promise<void> {
  const uploadId = field(asset, "upload_id");
  const assetId = field(asset, "id");
  const messages = field(field(asset, "errors"), "messages");
  if (typeof uploadId !== "string") {
    return;
  }
  const { error } = await admin.rpc("media_failed", {
    p_upload_id: uploadId,
    p_asset_id: typeof assetId === "string" ? assetId : "",
    p_message: Array.isArray(messages) ? messages.join(" ") : "",
  });
  if (error) {
    throw error;
  }
}

Deno.serve(async (request) => {
  const body = await request.text();
  if (!(await isFromMux(request, body))) {
    return new Response("Not allowed", { status: 401 });
  }
  const event: unknown = JSON.parse(body);
  const type = field(event, "type");
  const data = field(event, "data");
  const work = type === "video.asset.ready" ? assetReady(data) : type === "video.asset.errored" ? assetFailed(data) : null;
  if (work) {
    EdgeRuntime.waitUntil(work.catch((error) => console.error(`Handling ${type} failed`, error)));
  }
  return new Response("ok");
});
