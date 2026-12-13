import { type Candidate, type FeedWeights, rankForYou, tasteFrom } from "@/lib/for-you";
import { type ListingSummary, NO_FILTERS, type Result, searchShop } from "@/lib/listings";
import { POST_SUMMARY_COLUMNS, type PostKind, type PostSummary } from "@/lib/posts";
import { getReferences } from "@/lib/references";
import { getSavedListings } from "@/lib/saved";
import { getMyListings } from "@/lib/seller";
import { supabase } from "@/lib/supabase";

export type FeedItem = { type: "post"; post: PostSummary } | { type: "listing"; listing: ListingSummary };
export type Creator = NonNullable<PostSummary["author"]>;
export type FeedTab = "for_you" | "following" | "uploads" | "saved";
export type FeedFilter = "all" | "pieces" | PostKind;

export const FEED_TABS: { tab: FeedTab; label: string }[] = [
  { tab: "for_you", label: "For you" },
  { tab: "following", label: "Following" },
  { tab: "uploads", label: "Your uploads" },
  { tab: "saved", label: "Saved" },
];

export const FEED_FILTERS: { filter: FeedFilter; label: string }[] = [
  { filter: "all", label: "All" },
  { filter: "pieces", label: "Pieces" },
  { filter: "images", label: "Images" },
  { filter: "long_video", label: "Long form" },
  { filter: "short_video", label: "Shorts" },
  { filter: "audio", label: "Audio" },
  { filter: "article", label: "Articles" },
  { filter: "guide", label: "Guides" },
];

const FEED_SIZE = 60;
const MAX_CREATORS = 12;
const LISTING_COLUMNS = "id, title, price_pence, size, delivery_speeds, front_photo_path, status";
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

/** P7: the Inspiration tabs. Every tab returns posts and pieces; the filter picks between them. */
export async function getFeed(tab: FeedTab, myId: string | undefined): Promise<Result<FeedItem[]>> {
  if (tab === "for_you" || tab === "following") {
    return getRankedFeed(tab, myId);
  }
  if (!myId) {
    return { ok: true, value: [] };
  }
  const [posts, listings] =
    tab === "uploads"
      ? await Promise.all([getMyPosts(myId), getMyListings(myId)])
      : await Promise.all([getReferences(myId), getSavedListings(myId)]);
  if (!posts.ok) return posts;
  if (!listings.ok) return listings;
  return { ok: true, value: [...posts.value.map(asPost), ...listings.value.map(asListing)] };
}

/** D2 and P2: posts and pieces matching what I typed, posts first. */
export async function searchInspiration(query: string): Promise<Result<FeedItem[]>> {
  const [posts, listings] = await Promise.all([searchPosts(query), searchShop({ ...NO_FILTERS, query })]);
  if (!posts.ok) return posts;
  if (!listings.ok) return listings;
  return { ok: true, value: [...posts.value.map(asPost), ...listings.value.map(asListing)] };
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

/** D2: people who post, most followed first. With no words, the popular creators. */
export async function findCreators(query: string): Promise<Result<Creator[]>> {
  const { data, error } = await supabase.rpc("find_creators", { p_query: query.trim() || undefined });
  if (error) {
    console.error("Finding creators failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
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

export function filterFeed(items: FeedItem[], filter: FeedFilter): FeedItem[] {
  if (filter === "all") {
    return items;
  }
  if (filter === "pieces") {
    return items.filter((item) => item.type === "listing");
  }
  return items.filter((item) => item.type === "post" && item.post.kind === filter);
}

async function getRankedFeed(tab: "for_you" | "following", myId: string | undefined): Promise<Result<FeedItem[]>> {
  const [candidates, taste, weights] = await Promise.all([
    supabase.rpc("feed_candidates"),
    myId ? supabase.rpc("my_taste") : Promise.resolve({ data: [], error: null }),
    getFeedWeights(),
  ]);
  if (candidates.error || taste.error) {
    console.error("Loading the feed failed", candidates.error ?? taste.error);
    return { ok: false, message: LOAD_ERROR };
  }
  const all: Candidate[] = candidates.data.map((row) => ({
    kind: row.kind === "listing" ? "listing" : "post",
    id: row.id,
    tags: row.tags,
    publishedAt: row.published_at,
    likesThisWeek: row.likes_this_week,
    followed: row.followed,
  }));
  const chosen =
    tab === "following"
      ? all.filter((candidate) => candidate.followed).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      : rankForYou(all, tasteFrom(taste.data), weights.ok ? weights.value : DEFAULT_WEIGHTS, new Date());
  return summariesInOrder(chosen.slice(0, FEED_SIZE));
}

async function summariesInOrder(candidates: Candidate[]): Promise<Result<FeedItem[]>> {
  const postIds = candidates.filter((candidate) => candidate.kind === "post").map((candidate) => candidate.id);
  const listingIds = candidates.filter((candidate) => candidate.kind === "listing").map((candidate) => candidate.id);
  const [posts, listings] = await Promise.all([
    postIds.length ? supabase.from("posts").select(POST_SUMMARY_COLUMNS).in("id", postIds) : Promise.resolve({ data: [], error: null }),
    listingIds.length ? supabase.from("listings").select(LISTING_COLUMNS).in("id", listingIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (posts.error || listings.error) {
    console.error("Loading feed items failed", posts.error ?? listings.error);
    return { ok: false, message: LOAD_ERROR };
  }
  const postsById = new Map(posts.data.map((post) => [post.id, post]));
  const listingsById = new Map(listings.data.map((listing) => [listing.id, listing]));
  return {
    ok: true,
    value: candidates.flatMap((candidate): FeedItem[] => {
      const post = candidate.kind === "post" ? postsById.get(candidate.id) : undefined;
      const listing = candidate.kind === "listing" ? listingsById.get(candidate.id) : undefined;
      return post ? [asPost(post)] : listing ? [asListing(listing)] : [];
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

function asListing(listing: ListingSummary): FeedItem {
  return { type: "listing", listing };
}
