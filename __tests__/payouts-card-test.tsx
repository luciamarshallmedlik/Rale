import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { PayoutsCard } from "@/components/payouts-card";
import { getSavedPayoutSetup, type Payout } from "@/lib/payouts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/payouts", () => ({ ...jest.requireActual("@/lib/payouts"), getSavedPayoutSetup: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const payouts: Payout[] = [
  { id: "p1", amount_pence: 3800, status: "sent", sent_at: "2026-11-14T10:00:00Z", created_at: "2026-11-12T10:00:00Z", order: null },
  { id: "p2", amount_pence: 6000, status: "pending", sent_at: null, created_at: "2026-11-21T10:00:00Z", order: null },
  { id: "p3", amount_pence: 9000, status: "cancelled", sent_at: null, created_at: "2026-11-03T10:00:00Z", order: null },
];

test("the earnings card shows what I've made and what's pending, and opens my payouts", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "ready" });
  await render(<PayoutsCard sellerId="seller-id" payouts={payouts} />);

  expect(screen.getByText("£98")).toBeOnTheScreen();
  expect(screen.getByText("£60 pending")).toBeOnTheScreen();
  expect(await screen.findByText("See payouts")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "You've made £98, £60 pending" }));
  expect(router.push).toHaveBeenCalledWith("/payouts");
});

test("until payouts are set up, the card says so", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "not_started" });
  await render(<PayoutsCard sellerId="seller-id" payouts={[]} />);

  expect(screen.getByText("£0")).toBeOnTheScreen();
  expect(await screen.findByText("Set up payouts to get paid")).toBeOnTheScreen();
});
