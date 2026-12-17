import type { FeedItem } from "@/lib/feed";
import { layoutFeed } from "@/lib/feed-layout";
import type { PostSummary } from "@/lib/posts";

const post = (id: string, kind: PostSummary["kind"]): FeedItem => ({
  type: "post",
  post: { id, kind, title: id, caption: "", body: "", style_tags: [], published_at: null, author: null, post_media: [], post_videos: null },
});
const ids = (items: FeedItem[]) => items.map((item) => (item.type === "post" ? item.post.id : item.listing.id));
const describe = (blocks: ReturnType<typeof layoutFeed>) =>
  blocks.map((block) => (block.kind === "row" ? { row: ids(block.items) } : { columns: block.columns.map(ids) }));

test("short and long videos each get a full row; everything else shares the columns", () => {
  const heights = new Map([["a", 200], ["b", 200], ["c", 200]]);
  const blocks = layoutFeed([post("a", "article"), post("b", "guide"), post("s", "short_video"), post("l", "long_video"), post("c", "images")], 2, heights, 180);

  expect(describe(blocks)).toEqual([{ columns: [["a"], ["b"]] }, { row: ["s", "l"] }, { columns: [["c"], []] }]);
});

test("a video waits for the next cards until the columns above it end level, so there's no gap", () => {
  const heights = new Map([["tall", 400], ["short", 200], ["next", 200]]);
  const blocks = layoutFeed([post("tall", "images"), post("short", "article"), post("video", "short_video"), post("next", "guide")], 2, heights, 180);

  expect(describe(blocks)).toEqual([{ columns: [["tall"], ["short", "next"]] }, { row: ["video"] }]);
});

test("a video waits for no more than three cards, then the shorter column's last card stretches to close the gap", () => {
  const heights = new Map([["tall", 900], ["a", 200], ["b", 200], ["c", 200]]);
  const blocks = layoutFeed([post("tall", "images"), post("video", "long_video"), post("a", "article"), post("b", "article"), post("c", "article")], 2, heights, 180);

  expect(describe(blocks)).toEqual([{ columns: [["tall"], ["a", "b", "c"]] }, { row: ["video"] }]);
  expect(blocks[0]).toMatchObject({ stretch: [0, 300] });
});

test("each card goes in the shortest column", () => {
  const heights = new Map([["a", 500], ["b", 100], ["c", 100], ["d", 100]]);
  const blocks = layoutFeed([post("a", "images"), post("b", "article"), post("c", "article"), post("d", "article")], 2, heights, 180);

  expect(describe(blocks)).toEqual([{ columns: [["a"], ["b", "c", "d"]] }]);
});
