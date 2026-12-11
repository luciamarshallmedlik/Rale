import { formatDeadline, saleMessage, timeAgo } from "@/lib/notifications";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

test("deadlines are shown in London time", () => {
  expect(formatDeadline("2026-12-11T15:45:00Z")).toBe("3:45pm on Friday 11 December");
  // In summer London is an hour ahead.
  expect(formatDeadline("2026-07-10T13:00:00Z")).toBe("2pm on Friday 10 July");
});

test("a sale of several pieces names the first and counts the rest", () => {
  const piece = { title: "Pink taffeta shorts", price_pence: 700, listing: null };
  const order = { id: "o", items_pence: 3100, confirm_by: null, order_items: [piece, piece, piece] };

  expect(saleMessage(order)).toBe("You sold Pink taffeta shorts and 2 more pieces for £31.");
});

test("times are short, like the prototype's inbox", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  expect(timeAgo("2026-12-11T11:59:30Z", now)).toBe("now");
  expect(timeAgo("2026-12-11T11:50:00Z", now)).toBe("10m");
  expect(timeAgo("2026-12-11T09:00:00Z", now)).toBe("3h");
  expect(timeAgo("2026-12-09T12:00:00Z", now)).toBe("2d");
});
