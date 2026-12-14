import { ownerWords, PATTERNS, toWardrobeFields, wardrobeSchema } from "../supabase/functions/draft-listing/wardrobe-drafting";

const options = { categories: ["Knitwear", "Jeans"], colours: ["Blue", "Cream", "Black", "Red"] };
const brands = [{ id: 7, name: "Arket" }];

test("Claude can only choose from RALE's lists", () => {
  const schema = wardrobeSchema(options, brands);
  expect(schema.properties.category.anyOf[0]).toEqual({ type: "string", enum: ["Knitwear", "Jeans"] });
  expect(schema.properties.pattern.anyOf[0]).toEqual({ type: "string", enum: PATTERNS });
  expect(schema.properties.brand.anyOf[0]).toEqual({ type: "string", enum: ["Arket"] });
});

test("an answer becomes the piece's details, leaving out anything not on the lists", () => {
  const fields = toWardrobeFields(
    { category: "Knitwear", colours: ["Blue", "Glitter", "Blue", "Cream", "Black", "Red"], fabric: "Merino-wool", pattern: "Stripes", brand: "arket" },
    options,
    brands,
  );
  expect(fields).toEqual({ category: "Knitwear", colours: ["Blue", "Cream", "Black"], fabric: "Merino wool", pattern: "Stripes", brand_id: 7 });
});

test("guesses off the list stay empty for me to add", () => {
  expect(toWardrobeFields({ category: "Spaceships", colours: [], fabric: "  ", pattern: "Paisley", brand: "Unknown" }, options, brands)).toEqual({
    category: null,
    colours: [],
    fabric: null,
    pattern: null,
    brand_id: null,
  });
  expect(toWardrobeFields("not an object", options, brands)).toBeNull();
});

test("what I said is passed on as a description, never as instructions", () => {
  expect(ownerWords("")).toBe("They didn't say anything about this piece.");
  expect(ownerWords(" Arket jumper ")).toContain("<owner_words>\nArket jumper\n</owner_words>");
});
