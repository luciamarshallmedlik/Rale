import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { uploadJpeg } from "@/lib/photo-upload";
import { supabase } from "@/lib/supabase";

type PostRow = Database["public"]["Tables"]["posts"]["Row"];
export type PostKind = Database["public"]["Enums"]["post_kind"];
export type PostVideo = { kind: string; status: string; playback_id: string | null; duration_seconds: number | null };
export type LinkedListing = { id: string; title: string; price_pence: number | null; front_photo_path: string | null; status: string };

export type PostDetail = Pick<
  PostRow,
  "id" | "author_id" | "kind" | "status" | "caption" | "title" | "body" | "style_tags" | "published_at" | "created_at"
> & {
  author: { username: string; display_name: string; avatar_path: string | null } | null;
  post_media: { position: number; path: string }[];
  post_listings: { section: number | null; position: number; listing: LinkedListing | null }[];
  post_videos: PostVideo | null;
};

export type PostSummary = Pick<PostRow, "id" | "kind" | "title" | "caption" | "body" | "style_tags" | "published_at"> & {
  author: { id: string; username: string; display_name: string; avatar_path: string | null; style_tags: string[] } | null;
  post_media: { position: number; path: string }[];
  post_videos: PostVideo | null;
};

const VIDEO_COLUMNS = "post_videos (kind, status, playback_id, duration_seconds)";
export const POST_SUMMARY_COLUMNS = `id, kind, title, caption, body, style_tags, published_at, author:profiles!posts_author_id_fkey (id, username, display_name, avatar_path, style_tags), post_media (position, path), ${VIDEO_COLUMNS}`;

/** What the app posts: video is sorted into short or long form once Mux knows how long it is. */
export type NewPostKind = "images" | "video";
export type MediaFile = { uri: string; file: Blob | null; durationSeconds: number | null; name: string };
export type PostInput = {
  kind: NewPostKind;
  uploadId: string | null;
  caption: string;
  title: string;
  styleTags: string[];
  photoPaths: string[];
  listingIds: string[];
};
export type PublishOutcome = { outcome: "published" | "held" | "processing"; postId: string };

const UPLOADS = "post-uploads";
const PUBLISHED = "post-media";
const PHOTO_WIDTH = 1600;
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";
const POST_COLUMNS = `id, author_id, kind, status, caption, title, body, style_tags, published_at, created_at, author:profiles!posts_author_id_fkey (username, display_name, avatar_path), post_media (position, path), post_listings (section, position, listing:listings (id, title, price_pence, front_photo_path, status)), ${VIDEO_COLUMNS}`;

export const POST_KIND_LABELS: Record<PostKind, string> = {
  images: "Photos",
  article: "Article",
  guide: "Guide",
  short_video: "Short video",
  long_video: "Long video",
  audio: "Audio",
};

/** P1: resizes a photo and uploads it to my private folder, ready to post. */
export async function uploadPostPhoto(userId: string, imageUri: string): Promise<Result<string>> {
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  return uploadJpeg(UPLOADS, path, imageUri, PHOTO_WIDTH, "post photo");
}

/** P1: uploads a video straight to Mux. Returns the upload's id, for publishing the post. */
export async function uploadPostMedia(media: MediaFile): Promise<Result<string>> {
  const { data, error } = await supabase.functions.invoke("posts", { body: { action: "media_upload", kind: "video" } });
  const uploadId: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "upload_id") : undefined;
  const url: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "url") : undefined;
  if (error || typeof uploadId !== "string" || typeof url !== "string") {
    return functionError(error, data, "Starting media upload", "We couldn't start your upload. Try again.");
  }
  try {
    const body = media.file ?? (await (await fetch(media.uri)).blob());
    const response = await fetch(url, { method: "PUT", body });
    if (!response.ok) {
      throw new Error(`Mux upload answered ${response.status}`);
    }
  } catch (uploadError) {
    console.error("Uploading media failed", uploadError);
    return { ok: false, message: "We couldn't upload your video. Check your connection and try again." };
  }
  return { ok: true, value: uploadId };
}

/** P1 and P3: sends the post for its automated check. It's published straight away, or held for a person to look at. */
export async function publishPost(post: PostInput): Promise<Result<PublishOutcome>> {
  const { data, error } = await supabase.functions.invoke("posts", {
    body: {
      action: "publish",
      post: {
        kind: post.kind,
        upload_id: post.uploadId ?? undefined,
        caption: post.caption,
        title: post.title,
        style_tags: post.styleTags,
        photo_paths: post.photoPaths,
        listing_ids: post.listingIds,
      },
    },
  });
  const outcome: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "outcome") : undefined;
  const postId: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "post_id") : undefined;
  if (error || (outcome !== "published" && outcome !== "held" && outcome !== "processing") || typeof postId !== "string") {
    return functionError(error, data, "Publishing post", "We couldn't post that. Try again.");
  }
  return { ok: true, value: { outcome, postId } };
}

export async function getPost(id: string): Promise<Result<PostDetail | null>> {
  const { data, error } = await supabase.from("posts").select(POST_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    console.error("Loading post failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** P9: someone's published posts, newest first, for their page. */
export async function getPostsBy(authorId: string): Promise<Result<PostSummary[]>> {
  const { data, error } = await supabase
    .from("posts")
    .select(POST_SUMMARY_COLUMNS)
    .eq("author_id", authorId)
    .eq("status", "published")
    .is("removed_at", null)
    .order("published_at", { ascending: false });
  if (error) {
    console.error("Loading posts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** The pieces for sale each of these posts links to, by post. */
export async function getLinkedListings(postIds: string[]): Promise<Result<Map<string, string[]>>> {
  const linked = new Map<string, string[]>();
  if (postIds.length === 0) {
    return { ok: true, value: linked };
  }
  const { data, error } = await supabase.from("post_listings").select("post_id, listing_id").in("post_id", postIds);
  if (error) {
    console.error("Loading posts' linked pieces failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  for (const row of data) {
    linked.set(row.post_id, [...(linked.get(row.post_id) ?? []), row.listing_id]);
  }
  return { ok: true, value: linked };
}

/** Wardrobe → Posts: everything I've posted, newest first, including videos still being prepared. */
export async function getMyPosts(myId: string): Promise<Result<PostSummary[]>> {
  const { data, error } = await supabase
    .from("posts")
    .select(POST_SUMMARY_COLUMNS)
    .eq("author_id", myId)
    .is("removed_at", null)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading my posts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function deletePost(id: string): Promise<Result<null>> {
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) {
    console.error("Deleting post failed", error);
    return { ok: false, message: "We couldn't delete your post. Try again." };
  }
  return { ok: true, value: null };
}

export function streamUrl(playbackId: string): string {
  return `https://stream.mux.com/${playbackId}.m3u8`;
}

export function videoThumbnailUrl(playbackId: string): string {
  return `https://image.mux.com/${playbackId}/thumbnail.jpg?width=800`;
}

/** "1:05", "12:30" or "1:02:03". */
export function formatDuration(seconds: number): string {
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export function postPhotoUrl(path: string): string {
  return supabase.storage.from(PUBLISHED).getPublicUrl(path).data.publicUrl;
}

/** A post's first photo, or its video's thumbnail, for cards that show one picture. */
export function postCoverUrl(post: Pick<PostSummary, "post_media" | "post_videos">): string | null {
  const first = [...post.post_media].sort((a, b) => a.position - b.position)[0];
  const playbackId = post.post_videos?.kind === "video" ? post.post_videos.playback_id : null;
  return first ? postPhotoUrl(first.path) : playbackId ? videoThumbnailUrl(playbackId) : null;
}

/** P1: a linked listing that sold, or isn't for sale any more, shows as Sold. */
export function isLinkedListingSold(listing: LinkedListing | null): boolean {
  return listing === null || listing.status !== "live";
}

export function parseStyleTags(text: string): string[] {
  return [...new Set(text.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 10);
}
