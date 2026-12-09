import { type DraftChanges, missingFields, parsePrice, priceInput } from "@/lib/drafts";
import { formatPostcode } from "@/lib/seller";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const complete: DraftChanges = {
  title: "Green silk wrap dress",
  brand_id: 5,
  category: "Dresses",
  size: "10",
  colours: [],
  fabric: "",
  condition: "Excellent",
  description: "",
  price_pence: 4500,
  delivery_speeds: ["standard"],
};

test("a draft is ready once title, brand, category, size, condition, price and a delivery speed are filled in", () => {
  expect(missingFields(complete)).toEqual([]);
});

test("an empty draft lists everything it still needs", () => {
  const empty = { ...complete, title: " ", brand_id: null, category: null, size: null, condition: null, price_pence: null, delivery_speeds: [] };
  expect(missingFields(empty)).toEqual(["Title", "Brand", "Category", "Size", "Condition", "Price", "Delivery"]);
});

test("prices are whole pounds and pence from £1 to £10,000", () => {
  expect(parsePrice("45")).toBe(4500);
  expect(parsePrice("£12.50")).toBe(1250);
  expect(parsePrice("1")).toBe(100);
  expect(parsePrice("10000")).toBe(1_000_000);
  expect(parsePrice("0.99")).toBeNull();
  expect(parsePrice("10000.01")).toBeNull();
  expect(parsePrice("12.5")).toBeNull();
  expect(parsePrice("twelve")).toBeNull();
});

test("the price field shows pounds, with pence only when there are some", () => {
  expect(priceInput(4500)).toBe("45");
  expect(priceInput(1250)).toBe("12.50");
  expect(priceInput(null)).toBe("");
});

test("postcodes are shown the way the server stores them", () => {
  expect(formatPostcode("e83pn")).toBe("E8 3PN");
  expect(formatPostcode(" sw1a  1aa ")).toBe("SW1A 1AA");
});
