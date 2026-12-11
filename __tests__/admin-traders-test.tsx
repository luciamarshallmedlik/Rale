import { fireEvent, render, screen } from "@testing-library/react-native";

import TradersScreen from "@/app/admin/traders";
import { decideTraderReview, getTraderReviews, type TraderReview } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/admin", () => ({ ...jest.requireActual("@/lib/admin"), getTraderReviews: jest.fn(), decideTraderReview: jest.fn() }));

const review: TraderReview = {
  review_id: "review-id",
  seller_id: "seller-id",
  username: "hattie",
  display_name: "Hattie",
  month: "2026-12-01",
  listings_count: 63,
  status: "open",
  created_at: "2026-12-11T10:00:00Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(decideTraderReview).mockResolvedValue({ ok: true, value: null });
});

test("a moderator asks a flagged seller to confirm how they sell, with a reason", async () => {
  jest.mocked(getTraderReviews).mockResolvedValue({ ok: true, value: [review] });
  await render(<TradersScreen />);

  expect(await screen.findByText("@hattie, 63 listings in December 2026")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Ask them to confirm" }));
  expect(screen.getByText(/Write the reason first./)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason"), "63 pieces this month");
  await fireEvent.press(screen.getByRole("button", { name: "Ask them to confirm" }));

  expect(decideTraderReview).toHaveBeenCalledWith("review-id", "ask", "63 pieces this month");
});

test("once asked, a moderator can make them a business seller but not ask again", async () => {
  jest.mocked(getTraderReviews).mockResolvedValue({ ok: true, value: [{ ...review, status: "asked" }] });
  await render(<TradersScreen />);

  expect(await screen.findByText("Asked to confirm, waiting for them")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Ask them to confirm" })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Reason"), "Sells new stock");
  await fireEvent.press(screen.getByRole("button", { name: "Make business seller" }));

  expect(decideTraderReview).toHaveBeenCalledWith("review-id", "make_business", "Sells new stock");
});
