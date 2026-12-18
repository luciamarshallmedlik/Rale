import { creatorRails, railCards, railsForOccasion } from "@/lib/creator-rails";
import type { FeedItem } from "@/lib/feed";
import { NO_FILTERS } from "@/lib/listings";
import type { SharedPiece } from "@/lib/wardrobe";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const person = (id: string) => ({ id, username: id, display_name: id, avatar_path: null, style_tags: [] });
const post = (id: string, who: string, title = ""): FeedItem => ({
  type: "post",
  post: { id, kind: "images", title, caption: "", body: "", style_tags: [], published_at: "2026-12-12T10:00:00Z", author: person(who), post_media: [], post_videos: null },
});
const piece = (id: string, ownerId: string, colours: string[] = []): SharedPiece => ({ id, ownerId, photoUrl: null, colours, fabric: "" });
const shape = (feed: FeedItem[], pieces: SharedPiece[]) =>
  creatorRails(feed, pieces, "me").map((rail) => [rail.creator.id, railCards(rail).map((card) => (card.type === "post" ? card.post.id : card.pieces.map((p) => p.id).join("+")))]);

test("each creator's row has their posts in order, with four shared pieces after the second post and after every fourth after that", () => {
  const feed = ["1", "2", "3", "4", "5", "6", "7"].map((id) => post(id, "bea"));
  const pieces = ["a", "b", "c", "d", "e", "f"].map((id) => piece(id, "bea"));

  expect(shape(feed, pieces)).toEqual([["bea", ["1", "2", "a+b+c+d", "3", "4", "5", "6", "e+f", "7"]]]);
});

test("a creator with one post still shows their pieces, and someone with no shared pieces shows only posts", () => {
  expect(shape([post("1", "bea"), post("2", "mina"), post("3", "mina")], [piece("a", "bea")])).toEqual([
    ["bea", ["1", "a"]],
    ["mina", ["2", "3"]],
  ]);
});

const occasion = { id: "o", name: "Tom’s wedding", filters: { ...NO_FILTERS, colours: ["Pink"] }, brief: "", looksFor: [] };
const order = (rails: ReturnType<typeof creatorRails>) => rails.map((rail) => [rail.creator.id, rail.posts.map((p) => p.id)]);

test("like the Shop, an occasion shows only what matches it: posts linking to pieces its Shop search finds first, then posts mentioning it, then pink pieces", () => {
  const feed = [post("1", "bea"), post("2", "mina", "Wedding guest edit"), post("3", "nina"), post("4", "sam"), post("5", "sam")];
  const rails = creatorRails(feed, [piece("a", "nina", ["Pink"]), piece("b", "nina", ["Grey"])], "me");
  const match = { occasion, listingIds: new Set(["l1"]), linkedListings: new Map([["5", ["l1"]]]) };

  const shown = railsForOccasion(rails, match);
  expect(order(shown)).toEqual([
    ["sam", ["5"]],
    ["mina", ["2"]],
    ["nina", []],
  ]);
  expect(shown[2].pieces.map((p) => p.id)).toEqual(["a"]);
  expect(order(railsForOccasion(rails, null)).map(([id]) => id)).toEqual(["bea", "mina", "nina", "sam"]);
});

test("an occasion nothing matches leaves no rows", () => {
  const rails = creatorRails([post("1", "bea")], [], "me");
  expect(railsForOccasion(rails, { occasion, listingIds: new Set(), linkedListings: new Map() })).toEqual([]);
});
