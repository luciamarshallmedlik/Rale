import { kindShares, type KindShares, mixKinds } from "@/lib/feed-mix";
import { type Candidate, type FeedWeights, rankForYou, tasteFrom } from "@/lib/for-you";
import type { ListingSummary, Result } from "@/lib/listings";
import { POST_SUMMARY_COLUMNS, type PostKind, type PostSummary } from "@/lib/posts";
import { getReferences } from "@/lib/references";
import { supabase } from "@/lib/supabase";

export type FeedItem = { type: "post"; post: PostSummary } | { type: "listing"; listing: ListingSummary };
export type Creator = NonNullable<PostSummary["author"]>;
export type FeedTab = "for_you" | "following" | "uploads" | "saved";
export type FeedFilter = "all" | PostKind;

export const FEED_TABS: { tab: FeedTab; label: string }[] = [
  { tab: "for_you", label: "For you" },
  { tab: "following", label: "Following" },
  { tab: "uploads", label: "Your uploads" },
  { tab: "saved", label: "Saved" },
];

export const FEED_FILTERS: { filter: FeedFilter; label: string }[] = [
  { filter: "all", label: "All" },
  { filter: "images", label: "Images" },
  { filter: "long_video", label: "Long form" },
  { filter: "short_video", label: "Shorts" },
  { filter: "audio", label: "Audio" },
  { filter: "article", label: "Articles" },
  { filter: "guide", label: "Guides" },
];

const FEED_SIZE = 60;
// For you looks this far down the ranking for posts of each kind to mix in.
const MIX_POOL = 120;
const MAX_CREATORS = 12;
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

export const DEFAULT_WEIGHTS: FeedWeights = { taste: 1, following: 3, popularity: 1, recency: 4, skip: 1, recencyHalfLifeHours: 72 };

export async function getFeedWeights(): Promise<Result<FeedWeights>> {
  const { data, error } = await supabase.from("feed_weights").select("taste, following, popularity, recency, skip, recency_half_life_hours").single();
  if (error) {
    console.error("Loading feed weights failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: {
      taste: data.taste,
      following: data.following,
      popularity: data.popularity,
      recency: data.recency,
      skip: data.skip,
      recencyHalfLifeHours: data.recency_half_life_hours,
    },
  };
}

/** P7: the Inspiration tabs. Inspiration is posts only: images, videos, audio, articles and guides. Pieces for sale live in the Shop. */
export async function getFeed(tab: FeedTab, myId: string | undefined): Promise<Result<FeedItem[]>> {
  if (tab === "for_you" || tab === "following") {
    return getRankedFeed(tab, myId);
  }
  if (!myId) {
    return { ok: true, value: [] };
  }
  const posts = tab === "uploads" ? await getMyPosts(myId) : await getReferences(myId);
  return posts.ok ? { ok: true, value: posts.value.map(asPost) } : posts;
}

/** D2 and P2: posts matching what I typed. */
export async function searchInspiration(query: string): Promise<Result<FeedItem[]>> {
  const posts = await searchPosts(query);
  return posts.ok ? { ok: true, value: posts.value.map(asPost) } : posts;
}

async function searchPosts(query: string): Promise<Result<PostSummary[]>> {
  const { data: ids, error } = await supabase.rpc("search_posts", { p_query: query });
  if (error) {
    console.error("Searching posts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  if (ids.length === 0) {
    return { ok: true, value: [] };
  }
  const { data, error: loadError } = await supabase.from("posts").select(POST_SUMMARY_COLUMNS).in("id", ids);
  if (loadError) {
    console.error("Loading found posts failed", loadError);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: ids.flatMap((id) => data.filter((post) => post.id === id)) };
}

/** The authors of the posts For you ranks highest, once each, leaving me out. */
export function creatorsIn(feed: FeedItem[], myId: string | undefined): Creator[] {
  const creators: Creator[] = [];
  for (const item of feed) {
    const author = item.type === "post" ? item.post.author : null;
    if (author && author.id !== myId && !creators.some((creator) => creator.id === author.id)) {
      creators.push(author);
    }
  }
  return creators.slice(0, MAX_CREATORS);
}

export function postsIn(items: FeedItem[]): PostSummary[] {
  return items.flatMap((item) => (item.type === "post" ? [item.post] : []));
}

export function filterFeed(items: FeedItem[], filter: FeedFilter): FeedItem[] {
  if (filter === "all") {
    return items;
  }
  return items.filter((item) => item.type === "post" && item.post.kind === filter);
}

async function getRankedFeed(tab: "for_you" | "following", myId: string | undefined): Promise<Result<FeedItem[]>> {
  const [candidates, taste, kindTaste, weights] = await Promise.all([
    supabase.rpc("feed_candidates"),
    myId ? supabase.rpc("my_taste") : Promise.resolve({ data: [], error: null }),
    myId && tab === "for_you" ? supabase.rpc("my_kind_taste") : Promise.resolve({ data: [], error: null }),
    getFeedWeights(),
  ]);
  if (candidates.error || taste.error || kindTaste.error) {
    console.error("Loading the feed failed", candidates.error ?? taste.error ?? kindTaste.error);
    return { ok: false, message: LOAD_ERROR };
  }
  const all: Candidate[] = candidates.data.filter((row) => row.kind !== "listing").map((row) => ({
    kind: "post",
    id: row.id,
    tags: row.tags,
    publishedAt: row.published_at,
    likesThisWeek: row.likes_this_week,
    followed: row.followed,
  }));
  if (tab === "following") {
    const newestFirst = all.filter((candidate) => candidate.followed).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    return summariesInOrder(newestFirst.slice(0, FEED_SIZE));
  }
  const ranked = rankForYou(all, tasteFrom(taste.data), weights.ok ? weights.value : DEFAULT_WEIGHTS, new Date());
  const pool = await summariesInOrder(ranked.slice(0, MIX_POOL));
  return pool.ok ? { ok: true, value: mixed(pool.value, kindShares(kindTaste.data)).slice(0, FEED_SIZE) } : pool;
}

function mixed(items: FeedItem[], shares: KindShares): FeedItem[] {
  const posts = mixKinds(postsIn(items), shares);
  return posts.map(asPost);
}

async function summariesInOrder(candidates: Candidate[]): Promise<Result<FeedItem[]>> {
  const ids = candidates.map((candidate) => candidate.id);
  if (ids.length === 0) {
    return { ok: true, value: [] };
  }
  const { data, error } = await supabase.from("posts").select(POST_SUMMARY_COLUMNS).in("id", ids);
  if (error) {
    console.error("Loading feed items failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  const postsById = new Map(data.map((post) => [post.id, post]));
  return {
    ok: true,
    value: ids.flatMap((id) => {
      const post = postsById.get(id);
      return post ? [asPost(post)] : [];
    }),
  };
}

async function getMyPosts(myId: string): Promise<Result<PostSummary[]>> {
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

/** P7: opening a post and leaving within a few seconds makes its tags count less for me. */
export async function recordQuickSkip(myId: string, postId: string): Promise<void> {
  const { error } = await supabase.from("quick_skips").insert({ user_id: myId, post_id: postId });
  if (error && error.code !== "23505") {
    console.error("Recording a quick skip failed", error);
  }
}

function asPost(post: PostSummary): FeedItem {
  return { type: "post", post };
}
