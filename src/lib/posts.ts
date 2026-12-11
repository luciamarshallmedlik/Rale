import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type PostRow = Database["public"]["Tables"]["posts"]["Row"];
export type PostKind = Database["public"]["Enums"]["post_kind"];
export type LinkedListing = { id: string; title: string; price_pence: number | null; front_photo_path: string | null; status: string };

export type PostDetail = Pick<
  PostRow,
  "id" | "author_id" | "kind" | "status" | "caption" | "title" | "body" | "style_tags" | "published_at" | "created_at"
> & {
  author: { username: string; display_name: string; avatar_path: string | null } | null;
  post_media: { position: number; path: string }[];
  guide_sections: { position: number; heading: string; body: string }[];
  post_listings: { section: number | null; position: number; listing: LinkedListing | null }[];
};

export type PostSummary = Pick<PostRow, "id" | "kind" | "title" | "caption" | "body" | "style_tags" | "published_at"> & {
  author: { username: string; display_name: string; avatar_path: string | null } | null;
  post_media: { position: number; path: string }[];
};

export const POST_SUMMARY_COLUMNS =
  "id, kind, title, caption, body, style_tags, published_at, author:profiles!posts_author_id_fkey (username, display_name, avatar_path), post_media (position, path)";

export type GuideSectionInput = { heading: string; body: string; listingIds: string[] };
export type PostInput = {
  kind: PostKind;
  caption: string;
  title: string;
  body: string;
  styleTags: string[];
  photoPaths: string[];
  listingIds: string[];
  sections: GuideSectionInput[];
};
export type PublishOutcome = { outcome: "published" | "held"; postId: string };

const UPLOADS = "post-uploads";
const PUBLISHED = "post-media";
const PHOTO_WIDTH = 1600;
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";
const POST_COLUMNS =
  "id, author_id, kind, status, caption, title, body, style_tags, published_at, created_at, author:profiles!posts_author_id_fkey (username, display_name, avatar_path), post_media (position, path), guide_sections (position, heading, body), post_listings (section, position, listing:listings (id, title, price_pence, front_photo_path, status))";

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
  let body: ArrayBuffer;
  try {
    const rendered = await ImageManipulator.manipulate(imageUri).resize({ width: PHOTO_WIDTH }).renderAsync();
    const resized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    body = await (await fetch(resized.uri)).arrayBuffer();
  } catch (error) {
    console.error("Preparing post photo failed", error);
    return { ok: false, message: "We couldn't use one of those photos. Try a different one." };
  }
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await supabase.storage.from(UPLOADS).upload(path, body, { contentType: "image/jpeg" });
  if (error) {
    console.error("Uploading post photo failed", error);
    return { ok: false, message: "We couldn't upload your photos. Try again." };
  }
  return { ok: true, value: path };
}

/** P1 and P3: sends the post for its automated check. It's published straight away, or held for a person to look at. */
export async function publishPost(post: PostInput): Promise<Result<PublishOutcome>> {
  const { data, error } = await supabase.functions.invoke("posts", {
    body: {
      action: "publish",
      post: {
        kind: post.kind,
        caption: post.caption,
        title: post.title,
        body: post.body,
        style_tags: post.styleTags,
        photo_paths: post.photoPaths,
        listing_ids: post.listingIds,
        sections: post.sections.map((section) => ({ heading: section.heading, body: section.body, listing_ids: section.listingIds })),
      },
    },
  });
  const outcome: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "outcome") : undefined;
  const postId: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "post_id") : undefined;
  if (error || (outcome !== "published" && outcome !== "held") || typeof postId !== "string") {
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

export async function deletePost(id: string): Promise<Result<null>> {
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) {
    console.error("Deleting post failed", error);
    return { ok: false, message: "We couldn't delete your post. Try again." };
  }
  return { ok: true, value: null };
}

export function postPhotoUrl(path: string): string {
  return supabase.storage.from(PUBLISHED).getPublicUrl(path).data.publicUrl;
}

/** P1: a linked listing that sold, or isn't for sale any more, shows as Sold. */
export function isLinkedListingSold(listing: LinkedListing | null): boolean {
  return listing === null || listing.status !== "live";
}

export function parseStyleTags(text: string): string[] {
  return [...new Set(text.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 10);
}
