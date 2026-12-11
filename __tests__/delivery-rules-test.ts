import { arrivalFrom, collectionSlots, dropOffBy, readRequest } from "../supabase/functions/arrange-delivery/delivery";

const ORDER = "11111111-1111-4111-8111-111111111111";

test("collection windows are 2 hours from 8am to 8pm, starting at least an hour from now", () => {
  // 9:30am in London on Thursday 10 December.
  const slots = collectionSlots("next_day", new Date("2026-12-10T09:30:00Z"));

  expect(slots.slice(0, 2)).toEqual(["2026-12-10T12:00:00.000Z", "2026-12-10T14:00:00.000Z"]);
  expect(slots).toContain("2026-12-10T18:00:00.000Z");
  expect(slots).toContain("2026-12-11T08:00:00.000Z");
  expect(slots).not.toContain("2026-12-12T08:00:00.000Z");
  expect(slots).toHaveLength(10);
});

test("same day windows are today only, starting by 4pm", () => {
  expect(collectionSlots("same_day", new Date("2026-12-10T09:30:00Z"))).toEqual([
    "2026-12-10T12:00:00.000Z",
    "2026-12-10T14:00:00.000Z",
    "2026-12-10T16:00:00.000Z",
  ]);
});

test("standard can be collected over the next 3 days", () => {
  const slots = collectionSlots("standard", new Date("2026-12-10T21:00:00Z"));

  expect(slots[0]).toBe("2026-12-11T08:00:00.000Z");
  expect(slots).toHaveLength(12);
});

test("windows follow London time in summer", () => {
  // 7am in London is 6am GMT in July.
  expect(collectionSlots("next_day", new Date("2026-07-10T03:00:00Z"))[0]).toBe("2026-07-10T07:00:00.000Z");
});

test("drop off is by today for same day, and by tomorrow otherwise", () => {
  const now = new Date("2026-12-10T10:00:00Z");

  expect(dropOffBy("same_day", now)).toBe("2026-12-10");
  expect(dropOffBy("next_day", now)).toBe("2026-12-11");
  expect(dropOffBy("standard", now)).toBe("2026-12-11");
});

test("arrival counts from the day the parcel leaves the seller", () => {
  expect(arrivalFrom("same_day", "2026-12-10")).toBe("2026-12-10");
  expect(arrivalFrom("next_day", "2026-12-10")).toBe("2026-12-11");
  expect(arrivalFrom("standard", "2026-12-31")).toBe("2027-01-03");
});

test("requests must name an order and a way to send it", () => {
  expect(readRequest({ order_id: ORDER, action: "drop_off" })).toEqual({ orderId: ORDER, action: "drop_off" });
  expect(readRequest({ order_id: ORDER, action: "collection", starts_at: "2026-12-10T12:00:00Z" })).toEqual({
    orderId: ORDER,
    action: "collection",
    startsAt: "2026-12-10T12:00:00.000Z",
  });
  expect(readRequest({ order_id: "nope", action: "drop_off" })).toEqual({ message: "Choose an order." });
  expect(readRequest({ order_id: ORDER, action: "collection" })).toEqual({ message: "Choose a collection time." });
  expect(readRequest({ order_id: ORDER, action: "decline" })).toEqual({ orderId: ORDER, action: "decline" });
  expect(readRequest({ order_id: ORDER, action: "post" })).toEqual({ message: "action must be slots, collection, drop_off or decline." });
});
