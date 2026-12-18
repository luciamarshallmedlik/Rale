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

test("an occasion splits the rows into what matches it, best first, and the rest: posts linking to pieces its Shop search finds, then posts mentioning it, then pink pieces", () => {
  const feed = [post("1", "bea"), post("2", "mina", "Wedding guest edit"), post("3", "nina"), post("4", "sam"), post("5", "sam")];
  const rails = creatorRails(feed, [piece("a", "nina", ["Pink"]), piece("b", "nina", ["Grey"])], "me");
  const match = { occasion, listingIds: new Set(["l1"]), linkedListings: new Map([["5", ["l1"]]]) };

  const { matching, rest } = railsForOccasion(rails, match);
  expect(order(matching)).toEqual([
    ["sam", ["5"]],
    ["mina", ["2"]],
    ["nina", []],
  ]);
  expect(matching[2].pieces.map((p) => p.id)).toEqual(["a"]);
  expect(order(rest)).toEqual([
    ["bea", ["1"]],
    ["nina", ["3"]],
    ["sam", ["4"]],
  ]);
  expect(railsForOccasion(rails, null)).toEqual({ matching: [], rest: rails });
});

test("posts match through their style tags too: an interview finds workwear, a hen do finds colour and florals", () => {
  const tagged = (id: string, who: string, tags: string[]): FeedItem => {
    const item = post(id, who);
    return item.type === "post" ? { ...item, post: { ...item.post, style_tags: tags } } : item;
  };
  const rails = creatorRails([tagged("1", "bea", ["Workwear", "Tailoring"]), tagged("2", "mina", ["Colour", "Florals"]), tagged("3", "nina", ["Vintage"])], [], "me");
  const interview = { ...occasion, name: "Interview", filters: NO_FILTERS };
  const henDo = { ...occasion, name: "Hen do", brief: "Something pink", filters: NO_FILTERS, looksFor: ["pink dress"] };
  const none = { listingIds: new Set<string>(), linkedListings: new Map<string, string[]>() };

  expect(railsForOccasion(rails, { ...none, occasion: interview }).matching.map((rail) => rail.creator.id)).toEqual(["bea"]);
  expect(railsForOccasion(rails, { ...none, occasion: henDo }).matching.map((rail) => rail.creator.id)).toEqual(["mina"]);
});
