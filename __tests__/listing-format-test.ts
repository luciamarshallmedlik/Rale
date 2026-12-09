import { activeFilterCount, fastestDelivery, formatPrice, NO_FILTERS, PRICE_RANGES } from "@/lib/listings";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

test("prices show whole pounds without pence, and pence when there are some", () => {
  expect(formatPrice(800)).toBe("£8");
  expect(formatPrice(1050)).toBe("£10.50");
  expect(formatPrice(499)).toBe("£4.99");
});

test("tiles name the fastest delivery, and say nothing for standard only", () => {
  expect(fastestDelivery(["standard", "next_day", "same_day"])).toBe("Same day");
  expect(fastestDelivery(["next_day", "standard"])).toBe("Next day");
  expect(fastestDelivery(["standard"])).toBeNull();
});

test("the filter count counts each kind of filter once", () => {
  expect(activeFilterCount(NO_FILTERS)).toBe(0);
  expect(
    activeFilterCount({ ...NO_FILTERS, query: "linen", sizes: ["8", "10"], priceRange: PRICE_RANGES[0], soldBy: "brands" }),
  ).toBe(3);
});

test("delivery speed isn't counted as a filter, because it has its own button", () => {
  expect(activeFilterCount({ ...NO_FILTERS, deliverySpeeds: ["same_day"] })).toBe(0);
});
