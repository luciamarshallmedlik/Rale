import { type Creator, creatorsIn, type FeedItem } from "@/lib/feed";
import type { Occasion } from "@/lib/occasions";
import type { PostSummary } from "@/lib/posts";
import type { SharedPiece } from "@/lib/wardrobe";

export type RailCard = { type: "post"; post: PostSummary } | { type: "pieces"; pieces: SharedPiece[] };
export type CreatorRail = { creator: Creator; cards: RailCard[] };

const PIECES_PER_CARD = 4;
const POSTS_BEFORE_FIRST_CARD = 2;
const POSTS_BETWEEN_CARDS = 4;
const SHORTEST_TERM = 3;

/**
 * Inspiration, as in the prototype: a row for each creator For you ranks highest, with their posts in For you's order.
 * A card of four of their shared pieces comes after their second post, then after every fourth.
 */
export function creatorRails(feed: FeedItem[], pieces: SharedPiece[], myId: string | undefined): CreatorRail[] {
  return creatorsIn(feed, myId).map((creator) => {
    const posts = feed.flatMap((item) => (item.type === "post" && item.post.author?.id === creator.id ? [item.post] : []));
    const theirs = pieces.filter((piece) => piece.ownerId === creator.id);
    const cards: RailCard[] = [];
    let used = 0;
    const addPieces = () => {
      if (used < theirs.length) {
        cards.push({ type: "pieces", pieces: theirs.slice(used, used + PIECES_PER_CARD) });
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
    return { creator, cards };
  });
}

/** With an occasion chosen, the creators whose posts and pieces suit it most come first; the rest keep For you's order. */
export function railsForOccasion(rails: CreatorRail[], occasion: Occasion | null): CreatorRail[] {
  if (!occasion) {
    return rails;
  }
  const terms = [...occasion.looksFor, ...occasion.name.split(/\s+/)]
    .map((term) => term.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((term) => term.length >= SHORTEST_TERM);
  const colours = new Set(occasion.filters.colours);
  const fabrics = new Set(occasion.filters.fabrics);
  const suits = (card: RailCard): number => {
    if (card.type === "post") {
      const words = [card.post.title ?? "", card.post.caption ?? "", ...card.post.style_tags].join(" ").toLowerCase();
      return terms.some((term) => words.includes(term)) ? 1 : 0;
    }
    return card.pieces.filter((piece) => piece.colours.some((colour) => colours.has(colour)) || fabrics.has(piece.fabric)).length;
  };
  const score = (rail: CreatorRail) => rail.cards.reduce((total, card) => total + suits(card), 0);
  return rails
    .map((rail, index) => ({ rail, index, score: score(rail) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ rail }) => rail);
}
