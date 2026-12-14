import { type Payout, weeklyEarnings } from "@/lib/payouts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const payout = (id: string, pence: number, status: Payout["status"], createdAt: string): Payout => ({
  id,
  amount_pence: pence,
  status,
  sent_at: null,
  created_at: createdAt,
  order: null,
});

test("earnings add up by week, ending with this week, without cancelled payouts", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const totals = weeklyEarnings(
    [
      payout("this-week", 4000, "pending", "2026-12-13T10:00:00Z"),
      payout("also-this-week", 1000, "sent", "2026-12-14T09:00:00Z"),
      payout("last-week", 2500, "sent", "2026-12-05T10:00:00Z"),
      payout("cancelled", 9000, "cancelled", "2026-12-12T10:00:00Z"),
      payout("too-old", 7000, "sent", "2026-09-01T10:00:00Z"),
    ],
    now,
    4,
  );

  expect(totals).toEqual([0, 0, 2500, 5000]);
});
