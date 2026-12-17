import type { FeedItem } from "@/lib/feed";

/** `stretch`: how much taller, in points, each column's last card is drawn so the columns end level. */
export type FeedBlock = { kind: "columns"; columns: FeedItem[][]; stretch: number[] } | { kind: "row"; items: FeedItem[] };

// A video waits for more cards while the gap above it is bigger than this share of a column's width...
const CLOSE_ENOUGH = 0.4;
// ...but for no more than this many cards, so it stays near where it was in the feed.
const MOST_WAITED = 3;
// A guess at a card's height, as a share of a column's width, until it has been measured.
const GUESS = 1.4;

export const feedItemId = (item: FeedItem) => (item.type === "post" ? item.post.id : item.listing.id);

/** Videos are twice as wide as other cards, so on phones each has the whole row. */
export const isFullRow = (item: FeedItem) => item.type === "post" && (item.post.kind === "short_video" || item.post.kind === "long_video");

/**
 * P7: lays the feed out as blocks of masonry columns between full rows of videos. Each card goes in the shortest column.
 * A video waits for the next few cards while that levels the columns, then the last cards stretch to close what's left,
 * so there are no gaps.
 */
export function layoutFeed(items: FeedItem[], count: number, heights: Map<string, number>, columnWidth: number): FeedBlock[] {
  const width = Math.max(columnWidth, 1);
  const blocks: FeedBlock[] = [];
  let columns: FeedItem[][] = Array.from({ length: count }, () => []);
  let tops = Array.from({ length: count }, () => 0);
  let waiting: FeedItem[] = [];
  let waited = 0;

  const endColumns = () => {
    if (columns.some((column) => column.length > 0)) {
      const bottom = Math.max(...tops);
      blocks.push({ kind: "columns", columns, stretch: tops.map((top) => bottom - top) });
    }
    columns = Array.from({ length: count }, () => []);
    tops = tops.map(() => 0);
  };
  const addRows = () => {
    const last = blocks[blocks.length - 1];
    if (last?.kind === "row") {
      last.items.push(...waiting);
    } else {
      blocks.push({ kind: "row", items: waiting });
    }
    waiting = [];
    waited = 0;
  };

  for (const item of items) {
    if (isFullRow(item)) {
      waiting.push(item);
    } else {
      const shortest = tops.indexOf(Math.min(...tops));
      columns[shortest].push(item);
      tops[shortest] += heights.get(feedItemId(item)) ?? width * GUESS;
      waited += waiting.length > 0 ? 1 : 0;
    }
    if (waiting.length > 0 && (Math.max(...tops) - Math.min(...tops) < width * CLOSE_ENOUGH || waited >= MOST_WAITED)) {
      endColumns();
      addRows();
    }
  }
  endColumns();
  if (waiting.length > 0) {
    addRows();
  }
  return blocks;
}
