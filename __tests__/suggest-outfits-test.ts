import { describeRules, describeWardrobe, toOutfits, type WardrobeLine } from "../supabase/functions/suggest-outfits/outfits";

const pieces: WardrobeLine[] = [
  { id: "trousers", category: "Trousers", colours: ["Brown"], fabric: "Cotton", pattern: null },
  { id: "shirt", category: "Shirt", colours: ["Cream", "Brown"], fabric: null, pattern: "Stripes" },
  { id: "cardigan", category: null, colours: [], fabric: "Wool", pattern: null },
];

test("the wardrobe is numbered so Claude can name pieces, and rules are listed", () => {
  expect(describeWardrobe(pieces)).toBe("<wardrobe>\n1. Trousers, Brown, Cotton\n2. Shirt, Cream and Brown, Stripes\n3. Piece, Wool\n</wardrobe>");
  expect(describeRules([])).toBe("They haven't set any style rules.");
  expect(describeRules([{ category: "Nevers", body: "Never acrylic" }])).toBe("<style_rules>\nNevers: Never acrylic\n</style_rules>");
});

test("Claude's outfits are checked: real pieces only, each once, 2 to 4 pieces, no dashes, at most 3", () => {
  const outfits = toOutfits(
    {
      outfits: [
        { title: "Monday", description: "Brown trousers with the striped shirt — easy", pieces: [1, 2, 2] },
        { title: "Tuesday", description: "Just trousers", pieces: [1, 9] },
        { title: "", description: "No title", pieces: [1, 3] },
        { title: "Wednesday", description: "Shirt under the cardigan", pieces: [2, 3] },
        { title: "Thursday", description: "Trousers and cardigan", pieces: [1, 3] },
        { title: "Friday", description: "One too many", pieces: [1, 2] },
      ],
    },
    pieces,
  );
  expect(outfits).toEqual([
    { title: "Monday", description: "Brown trousers with the striped shirt easy", wardrobe_piece_ids: ["trousers", "shirt"] },
    { title: "Wednesday", description: "Shirt under the cardigan", wardrobe_piece_ids: ["shirt", "cardigan"] },
    { title: "Thursday", description: "Trousers and cardigan", wardrobe_piece_ids: ["trousers", "cardigan"] },
  ]);
  expect(toOutfits({ nope: [] }, pieces)).toBeNull();
});
