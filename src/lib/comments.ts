import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type PostCounts = { likes: number; comments: number; likedByMe: boolean };
export type PostComment = {
  id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  author: { username: string; display_name: string; avatar_path: string | null } | null;
};

export const MAX_COMMENT = 1000;
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** P5: likes and comments on posts, and whether I liked each one. */
export async function getPostCounts(postIds: string[]): Promise<Result<Map<string, PostCounts>>> {
  const { data, error } = await supabase.rpc("post_counts", { p_post_ids: postIds });
  if (error) {
    console.error("Loading post counts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: new Map(data.map((row) => [row.post_id, { likes: row.likes, comments: row.comments, likedByMe: row.liked_by_me }])) };
}

export async function setLiked(myId: string, postId: string, liked: boolean): Promise<Result<null>> {
  const { error } = liked
    ? await supabase.from("post_likes").insert({ user_id: myId, post_id: postId })
    : await supabase.from("post_likes").delete().eq("user_id", myId).eq("post_id", postId);
  if (error && error.code !== "23505") {
    console.error(liked ? "Liking failed" : "Unliking failed", error);
    return { ok: false, message: "That didn't work. Try again." };
  }
  return { ok: true, value: null };
}

export async function getComments(postId: string): Promise<Result<PostComment[]>> {
  const { data, error } = await supabase
    .from("comments")
    .select("id, author_id, parent_id, body, created_at, author:profiles!comments_author_id_fkey (username, display_name, avatar_path)")
    .eq("post_id", postId)
    .order("created_at");
  if (error) {
    console.error("Loading comments failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function addComment(myId: string, postId: string, body: string, parentId: string | null): Promise<Result<null>> {
  const text = body.trim();
  if (!text) {
    return { ok: false, message: "Write a comment first." };
  }
  if (text.length > MAX_COMMENT) {
    return { ok: false, message: "Keep comments to 1,000 characters." };
  }
  const { error } = await supabase.from("comments").insert({ author_id: myId, post_id: postId, body: text, parent_id: parentId });
  if (error) {
    console.error("Commenting failed", error);
    return { ok: false, message: error.code === "42501" ? "You can't comment on this post." : "We couldn't post your comment. Try again." };
  }
  return { ok: true, value: null };
}

export async function deleteComment(commentId: string): Promise<Result<null>> {
  const { error } = await supabase.from("comments").delete().eq("id", commentId);
  if (error) {
    console.error("Deleting comment failed", error);
    return { ok: false, message: "We couldn't delete that comment. Try again." };
  }
  return { ok: true, value: null };
}

/** Top level comments in order, each followed by its replies. */
export function threaded(comments: PostComment[]): { comment: PostComment; replies: PostComment[] }[] {
  return comments
    .filter((comment) => comment.parent_id === null)
    .map((comment) => ({ comment, replies: comments.filter((reply) => reply.parent_id === comment.id) }));
}
