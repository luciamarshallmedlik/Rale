import { creatorRails, railsForOccasion } from "@/lib/creator-rails";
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
  creatorRails(feed, pieces, "me").map((rail) => [rail.creator.id, rail.cards.map((card) => (card.type === "post" ? card.post.id : card.pieces.map((p) => p.id).join("+")))]);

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

test("an occasion puts creators whose posts mention it or whose pieces match its colours first, keeping the rest in order", () => {
  const rails = creatorRails([post("1", "bea"), post("2", "mina", "Wedding guest edit"), post("3", "nina")], [piece("a", "nina", ["Pink"])], "me");
  const occasion = { id: "o", name: "Tom’s wedding", filters: { ...NO_FILTERS, colours: ["Pink"] }, brief: "", looksFor: [] };

  expect(railsForOccasion(rails, occasion).map((rail) => rail.creator.id)).toEqual(["mina", "nina", "bea"]);
  expect(railsForOccasion(rails, null).map((rail) => rail.creator.id)).toEqual(["bea", "mina", "nina"]);
});
