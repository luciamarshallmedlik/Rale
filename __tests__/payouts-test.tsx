import { fireEvent, render, screen } from "@testing-library/react-native";

import Payouts from "@/app/(app)/payouts";
import { getPayouts, getSavedPayoutSetup, type Payout, refreshPayoutSetup, startPayoutSetup } from "@/lib/payouts";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/payouts", () => ({
  ...jest.requireActual("@/lib/payouts"),
  getPayouts: jest.fn(),
  getSavedPayoutSetup: jest.fn(),
  refreshPayoutSetup: jest.fn(),
  startPayoutSetup: jest.fn(),
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "seller-id" } } }) }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { back: jest.fn(), canGoBack: jest.fn(), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock("expo-linking", () => ({ createURL: () => "rale://" }));
jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));

const pending: Payout = {
  id: "p1",
  amount_pence: 700,
  status: "pending",
  sent_at: null,
  created_at: "2026-12-11T10:00:00Z",
  order: { order_number: "RALE20002" },
};
const paid: Payout = { ...pending, id: "p2", amount_pence: 2400, status: "sent", sent_at: "2026-12-14T10:00:00Z", order: { order_number: "RALE20001" } };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getPayouts).mockResolvedValue({ ok: true, value: [pending, paid] });
});

test("a seller who hasn't set up payouts is asked to, and Stripe's setup page opens", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "not_started" });
  jest.mocked(startPayoutSetup).mockResolvedValue({ ok: true, value: "https://connect.stripe.test/setup" });
  await render(<Payouts />);

  expect(await screen.findByText("Set up payouts to get paid")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Set up payouts" }));

  expect(startPayoutSetup).toHaveBeenCalledWith("rale://");
  expect(refreshPayoutSetup).not.toHaveBeenCalled();
});

test("pending and paid payouts are listed with their totals", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "ready" });
  await render(<Payouts />);

  expect(await screen.findByText("Payouts are set up")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Set up payouts" })).toBeNull();
  expect(screen.getByText("Order RALE20002")).toBeOnTheScreen();
  expect(screen.getByText("Pending: paid 2 days after delivery")).toBeOnTheScreen();
  expect(screen.getByText("Paid 14 December")).toBeOnTheScreen();
  expect(screen.getAllByText("£7")).toHaveLength(2);
  expect(screen.getAllByText("£24")).toHaveLength(2);
});

test("setup that Stripe is still checking says so", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "in_progress" });
  jest.mocked(refreshPayoutSetup).mockResolvedValue({ ok: true, value: "in_progress" });
  await render(<Payouts />);

  expect(await screen.findByText("Finish setting up payouts")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Carry on with Stripe" })).toBeOnTheScreen();
});

test("coming back from Stripe with setup finished shows payouts are set up", async () => {
  jest.mocked(getSavedPayoutSetup).mockResolvedValue({ ok: true, value: "in_progress" });
  jest.mocked(refreshPayoutSetup).mockResolvedValue({ ok: true, value: "ready" });
  await render(<Payouts />);

  expect(await screen.findByText("Payouts are set up")).toBeOnTheScreen();
});
