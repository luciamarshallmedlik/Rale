import { outputSchema, sellerWords, toDraftFields, withoutDashes } from "../supabase/functions/draft-listing/drafting";

const options = {
  categories: ["Dresses", "Tops"],
  sizes: ["10", "M"],
  colours: ["Green", "Black", "White", "Red"],
  conditions: ["Excellent", "Good"],
};
const brands = [
  { id: 5, name: "Ganni" },
  { id: 7, name: "Other / unbranded" },
  { id: 9, name: "Banned brand" },
];

const answer = {
  title: "Green silk wrap dress",
  brand: "Ganni",
  category: "Dresses",
  size: "10",
  colours: ["Green"],
  fabric: "Silk",
  condition: "Excellent",
  description: "A wrap dress with a tie waist.",
  price_pence: 4500,
};

test("a complete answer becomes a filled in draft", () => {
  expect(toDraftFields(answer, options, brands)).toEqual({
    title: "Green silk wrap dress",
    brand_id: 5,
    category: "Dresses",
    size: "10",
    colours: ["Green"],
    fabric: "Silk",
    condition: "Excellent",
    description: "A wrap dress with a tie waist.",
    price_pence: 4500,
  });
});

test("fields the AI couldn't work out stay empty, so the seller sees Add this", () => {
  const fields = toDraftFields({ ...answer, brand: null, size: null, condition: null, price_pence: null, colours: [] }, options, brands);

  expect(fields).toMatchObject({ brand_id: null, size: null, condition: null, price_pence: null, colours: [] });
});

test("anything outside RALE's lists or limits is left empty rather than saved", () => {
  const fields = toDraftFields(
    { ...answer, brand: "Unknown label", category: "Spaceships", colours: ["Green", "Mauve", "Green", "Black", "White", "Red"], price_pence: 50 },
    options,
    brands,
  );

  expect(fields).toMatchObject({ brand_id: null, category: null, colours: ["Green", "Black", "White"], price_pence: null });
});

test("a banned brand is kept, so the draft is marked for the seller to change", () => {
  expect(toDraftFields({ ...answer, brand: "Banned brand" }, options, brands)?.brand_id).toBe(9);
});

test("hyphens and dashes never reach the screen", () => {
  expect(withoutDashes("Bow-front top — cropped")).toBe("Bow front top cropped");
  expect(toDraftFields({ ...answer, title: "T-shirt", description: "  " }, options, brands)).toMatchObject({
    title: "T shirt",
    description: null,
  });
});

test("an answer that isn't an object is rejected", () => {
  expect(toDraftFields("not json", options, brands)).toBeNull();
  expect(toDraftFields(null, options, brands)).toBeNull();
});

test("the answer format only offers RALE's own choices", () => {
  const schema = outputSchema(options, brands);

  expect(schema.properties.brand.anyOf[0]).toEqual({ type: "string", enum: ["Ganni", "Other / unbranded", "Banned brand"] });
  expect(schema.properties.colours.items.enum).toEqual(options.colours);
  expect(schema.required).toHaveLength(9);
});

test("saying nothing is passed on as nothing said", () => {
  expect(sellerWords("  ")).toBe("The seller didn't say anything about this piece.");
  expect(sellerWords("Ganni, size 10")).toContain("<seller_words>\nGanni, size 10\n</seller_words>");
});
