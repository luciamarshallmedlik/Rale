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
 * With an occasion chosen, Inspiration follows that occasion as the Shop does, showing only what matches it:
 * posts linking to pieces its Shop search finds count most, then posts whose words match it, then shared pieces
 * in its colours or fabrics. Within each row the best matches come first, and the rows that match most move to the top.
 */
export function railsForOccasion(rails: CreatorRail[], match: OccasionMatch | null): CreatorRail[] {
  if (!match) {
    return rails;
  }
  const { occasion, listingIds, linkedListings } = match;
  const terms = [...occasion.looksFor, ...occasion.name.split(/\s+/), ...occasion.brief.split(/\s+/)]
    .map((term) => term.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((term) => term.length >= SHORTEST_TERM);
  const colours = new Set(occasion.filters.colours);
  const fabrics = new Set(occasion.filters.fabrics);
  const postScore = (post: PostSummary): number => {
    const links = (linkedListings.get(post.id) ?? []).some((id) => listingIds.has(id)) ? LINKS_A_MATCH : 0;
    const words = [post.title ?? "", post.caption ?? "", ...post.style_tags].join(" ").toLowerCase();
    return links + (terms.some((term) => words.includes(term)) ? 1 : 0);
  };
  const pieceScore = (piece: SharedPiece): number => (piece.colours.some((colour) => colours.has(colour)) || fabrics.has(piece.fabric) ? 1 : 0);
  const scored = rails.map((rail, index) => {
    const posts = matchesFirst(rail.posts, postScore);
    const pieces = matchesFirst(rail.pieces, pieceScore);
    const score = posts.reduce((total, post) => total + postScore(post), 0) + pieces.reduce((total, piece) => total + pieceScore(piece), 0);
    return { rail: { ...rail, posts, pieces }, index, score };
  });
  return scored
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ rail }) => rail);
}

/** Only the items that match, best first, ties keeping their order. */
function matchesFirst<T>(items: T[], score: (item: T) => number): T[] {
  return items
    .map((item, index) => ({ item, index, score: score(item) }))
    .filter(({ score: points }) => points > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
}
