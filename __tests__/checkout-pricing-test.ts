import {
  arrivalDate,
  buyerProtectionFee,
  type CheckoutRequest,
  isProblem,
  normalisePostcode,
  type Piece,
  priceCheckout,
  readRequest,
  sameDayOpen,
} from "../supabase/functions/create-checkout/pricing";

const BLOUSE = "11111111-1111-4111-8111-111111111111";
const SKIRT = "22222222-2222-4222-8222-222222222222";

function piece(overrides: Partial<Piece>): Piece {
  return {
    id: BLOUSE,
    seller_id: "seller",
    title: "Frill collar blouse",
    price_pence: 1050,
    delivery_speeds: ["next_day", "standard"],
    buyable: true,
    ...overrides,
  };
}

const request: CheckoutRequest = {
  listingIds: [BLOUSE, SKIRT],
  deliverySpeed: "next_day",
  address: { name: "Maya Okafor", address: "12 Mare Street", town: "London", postcode: "E8 3PN" },
  returnUrl: "http://localhost:8081/",
};

// 10am in London.
const MORNING = new Date("2026-12-10T10:00:00Z");

const blouse = piece({});
const skirt = piece({ id: SKIRT, title: "Cocoon midi skirt", price_pence: 2400 });

function price(overrides: Partial<Parameters<typeof priceCheckout>[0]>) {
  return priceCheckout({ buyerId: "buyer", request, pieces: [blouse, skirt], postagePence: 499, addressInLondon: true, now: MORNING, ...overrides });
}

test.each([
  [1000, 120],
  [1050, 123],
  [990, 120],
  [1, 70],
  [10, 71],
  [30, 72],
  [2999, 220],
])("the buyer protection fee on %ip of pieces is %ip: 5%% rounded to the nearest penny, plus 70p", (items, fee) => {
  expect(buyerProtectionFee(items)).toBe(fee);
});

test("the server works out the totals, and the fee isn't charged on postage", () => {
  expect(price({})).toMatchObject({ sellerId: "seller", itemsPence: 3450, postagePence: 499, feePence: 243, totalPence: 4192 });
});

test("pieces that are no longer available are named, and nothing is priced", () => {
  const sold = price({ pieces: [blouse, { ...skirt, buyable: false }] });
  expect(sold).toEqual({ message: "Some pieces are no longer available.", unavailable: ["Cocoon midi skirt"] });

  const gone = price({ pieces: [blouse] });
  expect(gone).toEqual({ message: "Some pieces are no longer available.", unavailable: ["A piece"] });
});

test("a checkout is one seller, never my own pieces, at a speed every piece offers", () => {
  expect(price({ pieces: [blouse, { ...skirt, seller_id: "other" }] })).toEqual({ message: "Check out one seller at a time." });
  expect(price({ buyerId: "seller" })).toEqual({ message: "You can't buy your own pieces." });
  expect(price({ pieces: [blouse, { ...skirt, delivery_speeds: ["standard"] }] })).toEqual({
    message: "Not every piece can go next day. Choose another delivery speed.",
  });
});

test("same day is only for London addresses", () => {
  const sameDay = { ...request, deliverySpeed: "same_day" as const };
  const pieces = [blouse, skirt].map((each) => ({ ...each, delivery_speeds: ["same_day" as const] }));

  expect(isProblem(price({ request: sameDay, pieces, addressInLondon: true }))).toBe(false);
  expect(price({ request: sameDay, pieces, addressInLondon: false })).toEqual({
    message: "Same day delivery is only for London addresses. Choose another delivery speed.",
  });
});

test("the request is checked: real pieces, a speed, a full UK address and a known return address", () => {
  const good = {
    listing_ids: [BLOUSE],
    delivery_speed: "standard",
    address: { name: " Maya ", address: "12 Mare Street", town: "London", postcode: "e83pn" },
    return_url: "rale://",
  };
  expect(readRequest(good)).toEqual({
    listingIds: [BLOUSE],
    deliverySpeed: "standard",
    address: { name: "Maya", address: "12 Mare Street", town: "London", postcode: "E8 3PN" },
    returnUrl: "rale://",
  });
  expect(readRequest({ ...good, listing_ids: [BLOUSE, BLOUSE] })).toEqual({ message: "Choose the pieces to check out." });
  expect(readRequest({ ...good, listing_ids: ["not an id"] })).toEqual({ message: "Choose the pieces to check out." });
  expect(readRequest({ ...good, delivery_speed: "teleport" })).toEqual({ message: "Choose a delivery speed." });
  expect(readRequest({ ...good, address: { ...good.address, town: " " } })).toEqual({
    message: "Enter your name, address and town.",
  });
  expect(readRequest({ ...good, address: { ...good.address, postcode: "12345" } })).toEqual({
    message: "Enter a UK postcode, like E8 3PN.",
  });
  expect(readRequest({ ...good, return_url: "https://evil.example/" })).toEqual({
    message: "The app sent a return address RALE doesn't recognise.",
  });
  expect(readRequest(null)).toEqual({ message: "Choose the pieces to check out." });
});

test("postcodes are tidied into the usual form", () => {
  expect(normalisePostcode("sw1a1aa")).toBe("SW1A 1AA");
  expect(normalisePostcode("not a postcode")).toBeNull();
});

test("arrival dates count from today in London", () => {
  const lateEvening = new Date("2026-12-09T23:30:00Z");
  expect(arrivalDate("same_day", lateEvening)).toBe("2026-12-09");
  expect(arrivalDate("next_day", lateEvening)).toBe("2026-12-10");
  expect(arrivalDate("standard", lateEvening)).toBe("2026-12-12");

  // In summer London is an hour ahead, so 23:30 GMT is already the next day there.
  expect(arrivalDate("same_day", new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
});

test("same day can be ordered until 2pm London time", () => {
  expect(sameDayOpen(new Date("2026-12-10T13:59:00Z"))).toBe(true);
  expect(sameDayOpen(new Date("2026-12-10T14:00:00Z"))).toBe(false);
  // In summer London is an hour ahead, so 13:30 GMT is already 2:30pm there.
  expect(sameDayOpen(new Date("2026-07-10T13:30:00Z"))).toBe(false);
});

test("same day orders after 2pm are refused", () => {
  const sameDay = { ...request, deliverySpeed: "same_day" as const };
  const pieces = [blouse, skirt].map((each) => ({ ...each, delivery_speeds: ["same_day" as const] }));

  expect(price({ request: sameDay, pieces, now: new Date("2026-12-10T15:00:00Z") })).toEqual({
    message: "Same day delivery can be ordered until 2pm. Choose another delivery speed.",
  });
});
