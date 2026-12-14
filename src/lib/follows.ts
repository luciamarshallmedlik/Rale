import type { Creator } from "@/lib/feed";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type FollowSummary = { followers: number; following: number; followedByMe: boolean };

const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** P4: how many people follow someone and they follow, and whether I follow them. */
export async function getFollowSummary(profileId: string, myId: string | undefined): Promise<Result<FollowSummary>> {
  const [followers, following, mine] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("followed_id", profileId),
    supabase.from("follows").select("followed_id", { count: "exact", head: true }).eq("follower_id", profileId),
    myId
      ? supabase.from("follows").select("follower_id").eq("follower_id", myId).eq("followed_id", profileId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const error = followers.error ?? following.error ?? mine.error;
  if (error) {
    console.error("Loading follows failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: { followers: followers.count ?? 0, following: following.count ?? 0, followedByMe: mine.data !== null } };
}

export async function setFollowing(myId: string, profileId: string, follow: boolean): Promise<Result<null>> {
  const { error } = follow
    ? await supabase.from("follows").insert({ follower_id: myId, followed_id: profileId })
    : await supabase.from("follows").delete().eq("follower_id", myId).eq("followed_id", profileId);
  if (error && error.code !== "23505") {
    console.error(follow ? "Following failed" : "Unfollowing failed", error);
    return { ok: false, message: follow ? "Couldn't follow. Try again." : "Couldn't unfollow. Try again." };
  }
  return { ok: true, value: null };
}

/** W3: the creators I follow, for Wardrobe → Creators. */
export async function getFollowing(myId: string): Promise<Result<Creator[]>> {
  const { data, error } = await supabase
    .from("follows")
    .select("creator:profiles!follows_followed_id_fkey (id, username, display_name, avatar_path, style_tags)")
    .eq("follower_id", myId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading who I follow failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data.flatMap((row) => (row.creator ? [row.creator] : [])) };
}

/** W3: the people who follow me, for Wardrobe → Creators → Followers. */
export async function getFollowers(myId: string): Promise<Result<Creator[]>> {
  const { data, error } = await supabase
    .from("follows")
    .select("follower:profiles!follows_follower_id_fkey (id, username, display_name, avatar_path, style_tags)")
    .eq("followed_id", myId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading my followers failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data.flatMap((row) => (row.follower ? [row.follower] : [])) };
}
