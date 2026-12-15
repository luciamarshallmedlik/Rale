import type { ShopListing } from "@/lib/listings";
import { type OccasionSignal, rankForOccasion } from "@/lib/occasion-taste";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const piece = (id: string, category: string, colours: string[], fabric = "", brand_id: number | null = null): ShopListing => ({
  id,
  title: id,
  price_pence: 1000,
  size: "12",
  delivery_speeds: [],
  front_photo_path: null,
  status: "live",
  category,
  colours,
  fabric,
  brand_id,
});

const shorts = piece("shorts", "Shorts", ["Black"], "80% polyester");
const jersey = piece("jersey", "Tops", ["Blue"], "Polyester");
const dress = piece("dress", "Dresses", ["Pink"], "Silk", 7);
const signal = (listing: ShopListing, kind: OccasionSignal["signal"]): OccasionSignal => ({ listingId: listing.id, signal: kind, listing });

test("with nothing learned yet, an occasion keeps the Shop's order, newest first", () => {
  expect(rankForOccasion([dress, shorts, jersey], []).map((item) => item.id)).toEqual(["dress", "shorts", "jersey"]);
});

test("pieces like the ones I opened, saved or wanted more of come first", () => {
  const ranked = rankForOccasion([dress, shorts, jersey], [signal(piece("other", "Tops", ["Grey"], "Polyester"), "more")]);
  expect(ranked.map((item) => item.id)).toEqual(["jersey", "shorts", "dress"]);
});

test("Not for this hides that piece and pushes similar ones down", () => {
  const silkTop = piece("silk top", "Tops", ["Pink"], "Silk", 7);
  const ranked = rankForOccasion([silkTop, dress, shorts], [signal(dress, "less")]);
  expect(ranked.map((item) => item.id)).toEqual(["shorts", "silk top"]);
});

test("saving counts for more than opening", () => {
  const ranked = rankForOccasion([dress, shorts], [signal(dress, "opened"), signal(shorts, "saved")]);
  expect(ranked.map((item) => item.id)).toEqual(["shorts", "dress"]);
});

test("words added to an occasion's feed lift pieces that mention them, without hiding the rest", () => {
  const ranked = rankForOccasion([shorts, jersey, dress], [], ["silk", "blue tops"]);

  expect(ranked.map((item) => item.id)).toEqual(["jersey", "dress", "shorts"]);
});
