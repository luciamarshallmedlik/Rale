import type { Creator } from "@/lib/feed";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

const MAX_CREATORS = 500;

/** Everyone who has published a post on RALE, A to Z, leaving me out. For the Creators page off Inspiration. */
export async function getCreators(myId: string | undefined): Promise<Result<Creator[]>> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_path, style_tags, posts!posts_author_id_fkey!inner (id)")
    .eq("posts.status", "published")
    .limit(1, { referencedTable: "posts" })
    .order("display_name")
    .limit(MAX_CREATORS);
  if (error) {
    console.error("Loading creators failed", error);
    return { ok: false, message: "We couldn't load creators. Check your connection and try again." };
  }
  return {
    ok: true,
    value: data
      .filter((profile) => profile.id !== myId)
      .map(({ id, username, display_name, avatar_path, style_tags }) => ({ id, username, display_name, avatar_path, style_tags })),
  };
}

/** Creators whose name or username contains what I typed, ignoring case and a leading @. */
export function matchCreators(creators: Creator[], query: string): Creator[] {
  const typed = query.trim().replace(/^@/, "").toLowerCase();
  if (!typed) {
    return creators;
  }
  return creators.filter((creator) => creator.display_name.toLowerCase().includes(typed) || creator.username.toLowerCase().includes(typed));
}
