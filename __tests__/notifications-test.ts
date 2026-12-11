import { formatDeadline, notificationLink, notificationMessage, saleMessage, timeAgo } from "@/lib/notifications";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

test("deadlines are shown in London time", () => {
  expect(formatDeadline("2026-12-11T15:45:00Z")).toBe("3:45pm on Friday 11 December");
  // In summer London is an hour ahead.
  expect(formatDeadline("2026-07-10T13:00:00Z")).toBe("2pm on Friday 10 July");
});

test("a sale of several pieces names the first and counts the rest", () => {
  const piece = { title: "Pink taffeta shorts", price_pence: 700, listing: null };
  const order = { id: "o", seller_id: "s", items_pence: 3100, confirm_by: null, pay_by: null, delivery_speed: "standard" as const, order_items: [piece, piece, piece] };

  expect(saleMessage(order)).toBe("You sold Pink taffeta shorts and 2 more pieces for £31.");
});

test("times are short, like the prototype's inbox", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  expect(timeAgo("2026-12-11T11:59:30Z", now)).toBe("now");
  expect(timeAgo("2026-12-11T11:50:00Z", now)).toBe("10m");
  expect(timeAgo("2026-12-11T09:00:00Z", now)).toBe("3h");
  expect(timeAgo("2026-12-09T12:00:00Z", now)).toBe("2d");
});

test("requests tell the seller when to answer, and the buyer what happened", () => {
  const piece = { title: "Pink taffeta shorts", price_pence: 700, listing: null };
  const order = {
    id: "o",
    seller_id: "s",
    items_pence: 700,
    confirm_by: "2026-12-11T13:00:00Z",
    pay_by: null,
    delivery_speed: "same_day" as const,
    order_items: [piece],
  };

  expect(notificationMessage("request", order)).toBe(
    "A buyer asked for same day delivery of Pink taffeta shorts for £7. Answer by 1pm on Friday 11 December.",
  );
  expect(notificationMessage("request_declined", order)).toBe(
    "Your same day request for Pink taffeta shorts was declined. You can check out with standard delivery instead.",
  );
});

test("buyers are told when a request lapses or an order is cancelled and refunded", () => {
  const order = {
    id: "o",
    seller_id: "s",
    items_pence: 700,
    confirm_by: null,
    pay_by: null,
    delivery_speed: "next_day" as const,
    order_items: [{ title: "Pink taffeta shorts", price_pence: 700, listing: null }],
  };

  expect(notificationMessage("request_lapsed", order)).toBe(
    "The seller didn't answer your next day request for Pink taffeta shorts in time. You can check out with standard delivery instead.",
  );
  expect(notificationMessage("order_cancelled", order)).toBe(
    "Your order of Pink taffeta shorts was cancelled because the seller didn't confirm it in time. You've been refunded in full.",
  );
});

test("tracking updates and payouts each say what happened, and open the sale or the order", () => {
  const order = {
    id: "o",
    seller_id: "s",
    items_pence: 3000,
    confirm_by: null,
    pay_by: null,
    delivery_speed: "standard" as const,
    order_items: [{ title: "Pink taffeta shorts", price_pence: 3000, listing: null }],
  };

  expect(notificationMessage("out_for_delivery", order)).toBe("Your parcel with Pink taffeta shorts is out for delivery.");
  expect(notificationMessage("delivery_failed", order)).toBe(
    "Delivery of your parcel with Pink taffeta shorts didn't go through. We're looking into it.",
  );
  expect(notificationMessage("payout_sent", order)).toBe("Your payout of £30 for Pink taffeta shorts is on its way to your bank.");
  expect(notificationLink("o", true)).toBe("/sale/o");
  expect(notificationLink("o", false)).toBe("/order/o");
});
