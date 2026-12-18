import { type Creator, creatorsIn, type FeedItem } from "@/lib/feed";
import type { Occasion } from "@/lib/occasions";
import type { PostSummary } from "@/lib/posts";
import type { SharedPiece } from "@/lib/wardrobe";

export type CreatorRail = { creator: Creator; posts: PostSummary[]; pieces: SharedPiece[] };
export type RailCard = { type: "post"; post: PostSummary } | { type: "pieces"; pieces: SharedPiece[] };
/** What an occasion matches, worked out the way the Shop does: the pieces for sale its search finds, and the posts that link to them. */
export type OccasionMatch = { occasion: Occasion; listingIds: Set<string>; linkedListings: Map<string, string[]> };

const PIECES_PER_CARD = 4;
const POSTS_BEFORE_FIRST_CARD = 2;
const POSTS_BETWEEN_CARDS = 4;
const SHORTEST_TERM = 3;
const LINKS_A_MATCH = 2;

/** Inspiration, as in the prototype: a row for each creator For you ranks highest, with their posts in For you's order and their shared pieces. */
export function creatorRails(feed: FeedItem[], pieces: SharedPiece[], myId: string | undefined): CreatorRail[] {
  return creatorsIn(feed, myId).map((creator) => ({
    creator,
    posts: feed.flatMap((item) => (item.type === "post" && item.post.author?.id === creator.id ? [item.post] : [])),
    pieces: pieces.filter((piece) => piece.ownerId === creator.id),
  }));
}

/** A row's cards: its posts, with a card of four shared pieces after the second post, then after every fourth. */
export function railCards({ posts, pieces }: CreatorRail): RailCard[] {
  const cards: RailCard[] = [];
  let used = 0;
  const addPieces = () => {
    if (used < pieces.length) {
      cards.push({ type: "pieces", pieces: pieces.slice(used, used + PIECES_PER_CARD) });
      used += PIECES_PER_CARD;
    }
  };
  posts.forEach((post, index) => {
    cards.push({ type: "post", post });
    const shown = index + 1;
    if (shown === POSTS_BEFORE_FIRST_CARD || (shown > POSTS_BEFORE_FIRST_CARD && (shown - POSTS_BEFORE_FIRST_CARD) % POSTS_BETWEEN_CARDS === 0)) {
      addPieces();
    }
  });
  if (posts.length < POSTS_BEFORE_FIRST_CARD) {
    addPieces();
  }
  return cards;
}

/**
 * Most posts carry only a creator's style tags, so these say which occasion words each common tag suits.
 * A post matches an occasion when one of its tags, or a word that tag suits, appears in the occasion.
 */
const TAG_HINTS: Record<string, string[]> = {
  workwear: ["interview", "office", "work", "meeting", "business", "client", "conference", "blazer", "suit", "shirt"],
  tailoring: ["interview", "office", "work", "meeting", "business", "client", "blazer", "suit", "trousers", "smart"],
  minimal: ["interview", "office", "work", "smart", "black", "white", "cream", "grey", "beige", "neutral"],
  neutrals: ["black", "white", "cream", "grey", "beige", "camel", "neutral", "office"],
  colour: ["party", "hen", "wedding", "birthday", "holiday", "summer", "festival", "pink", "red", "yellow", "green", "blue", "orange", "purple"],
  florals: ["wedding", "hen", "garden", "summer", "spring", "holiday", "brunch", "dress", "floral"],
  trends: ["party", "night", "festival", "birthday", "date", "going"],
  streetwear: ["casual", "weekend", "festival", "trainers", "travel", "everyday"],
  knitwear: ["winter", "autumn", "cosy", "christmas", "jumper", "cardigan", "knit", "wool"],
  handmade: ["crochet", "knit", "craft"],
  outerwear: ["winter", "autumn", "coat", "jacket", "travel", "rain"],
  layering: ["winter", "autumn", "travel", "coat", "jacket"],
  vintage: ["vintage", "retro", "thrift"],
  analogue: ["vintage", "retro"],
};

export type OccasionRails = { matching: CreatorRail[]; rest: CreatorRail[] };

/**
 * With an occasion chosen, Inspiration follows that occasion as the Shop does: the rows that match it come first,
 * best first, then everything else. Posts linking to pieces its Shop search finds count most, then posts whose words
 * or style tags suit it, then shared pieces in its colours or fabrics.
 */
export function railsForOccasion(rails: CreatorRail[], match: OccasionMatch | null): OccasionRails {
  if (!match) {
    return { matching: [], rest: rails };
  }
  const { occasion, listingIds, linkedListings } = match;
  const terms = [...occasion.looksFor, occasion.name, occasion.brief, occasion.filters.query, ...occasion.filters.colours, ...occasion.filters.fabrics]
    .join(" ")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length >= SHORTEST_TERM);
  const said = new Set(terms);
  const colours = new Set(occasion.filters.colours);
  const fabrics = new Set(occasion.filters.fabrics);
  const tagSuits = (tag: string) => said.has(tag.toLowerCase()) || (TAG_HINTS[tag.toLowerCase()] ?? []).some((word) => said.has(word));
  const postScore = (post: PostSummary): number => {
    const links = (linkedListings.get(post.id) ?? []).some((id) => listingIds.has(id)) ? LINKS_A_MATCH : 0;
    const words = [post.title ?? "", post.caption ?? ""].join(" ").toLowerCase();
    return links + (terms.some((term) => words.includes(term)) || post.style_tags.some(tagSuits) ? 1 : 0);
  };
  const pieceScore = (piece: SharedPiece): number => (piece.colours.some((colour) => colours.has(colour)) || fabrics.has(piece.fabric) ? 1 : 0);
  const scored = rails.map((rail, index) => {
    const posts = split(rail.posts, postScore);
    const pieces = split(rail.pieces, pieceScore);
    const score = posts.matching.reduce((total, post) => total + postScore(post), 0) + pieces.matching.length;
    return { index, score, matching: { ...rail, posts: posts.matching, pieces: pieces.matching }, rest: { ...rail, posts: posts.rest, pieces: pieces.rest } };
  });
  return {
    matching: scored
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ matching }) => matching),
    rest: scored.filter(({ rest }) => rest.posts.length > 0).map(({ rest }) => rest),
  };
}

/** The items that match, best first with ties keeping their order, and the rest in their order. */
function split<T>(items: T[], score: (item: T) => number): { matching: T[]; rest: T[] } {
  const scored = items.map((item, index) => ({ item, index, score: score(item) }));
  return {
    matching: scored
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ item }) => item),
    rest: scored.filter((entry) => entry.score === 0).map(({ item }) => item),
  };
}
