import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import DisputeScreen from "@/app/(app)/dispute/[orderId]";
import ReportProblem from "@/app/(app)/report-problem/[orderId]";
import { actOnDispute, bookReturn, canOpenDispute, type Dispute, getDispute, getReturnSlots, openDispute } from "@/lib/disputes";
import { getSellerSettings, NEW_SELLER_SETTINGS } from "@/lib/seller";

import { OUTCOME_MESSAGES, readDisputeRequest } from "../supabase/functions/disputes/request";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/disputes", () => ({
  ...jest.requireActual("@/lib/disputes"),
  getDispute: jest.fn(),
  openDispute: jest.fn(),
  actOnDispute: jest.fn(),
  getReturnSlots: jest.fn(),
  bookReturn: jest.fn(),
  disputePhotoUrls: async (paths: string[]) => paths.map((path) => `https://photos.test/${path}`),
}));
jest.mock("@/lib/seller", () => ({ ...jest.requireActual("@/lib/seller"), getSellerSettings: jest.fn() }));
const mockUser = { id: "buyer-id" };
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: mockUser } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => ({ orderId: "order-id" }),
}));

const ORDER = "6f9619ff-8b86-4d01-b42d-00cf4fc964ff";
const dispute: Dispute = {
  order_id: "order-id",
  buyer_id: "buyer-id",
  seller_id: "seller-id",
  reason: "undisclosed_damage",
  description: "There's a hole in the left sleeve.",
  photo_paths: ["buyer-id/order-id/1.jpg"],
  status: "awaiting_seller",
  respond_by: "2026-12-13T09:00:00Z",
  seller_missed: false,
  partial_refund_pence: null,
  seller_reply: null,
  seller_photo_paths: [],
  return_due_at: null,
  decision: null,
  decision_reason: null,
  return_shipment: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.id = "buyer-id";
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: dispute });
  jest.mocked(openDispute).mockResolvedValue({ ok: true, value: null });
  jest.mocked(actOnDispute).mockResolvedValue({ ok: true, value: null });
});

test("the server only accepts complete dispute requests", () => {
  expect(readDisputeRequest({ action: "open", order_id: ORDER, reason: "wrong_size", description: "Labelled 10, it's a 14." })).toEqual({
    action: "open",
    orderId: ORDER,
    reason: "wrong_size",
    description: "Labelled 10, it's a 14.",
    photoPaths: [],
  });
  expect(readDisputeRequest({ action: "open", order_id: ORDER, reason: "bored", description: "Changed my mind about it" })).toEqual({
    message: "Choose what went wrong.",
  });
  expect(readDisputeRequest({ action: "open", order_id: ORDER, reason: "other", description: "short" })).toHaveProperty("message");
  expect(readDisputeRequest({ action: "reply", order_id: ORDER, reply: "It was fine", photo_paths: Array(7).fill("a") })).toEqual({
    message: "Add up to 6 photos.",
  });
  expect(readDisputeRequest({ action: "partial_refund", order_id: ORDER, amount_pence: 50 })).toHaveProperty("message");
  expect(readDisputeRequest({ action: "escalate", order_id: ORDER })).toEqual({ action: "escalate", orderId: ORDER });
  expect(readDisputeRequest({ action: "escalate", order_id: "nope" })).toEqual({ message: "Choose an order." });
  expect(readDisputeRequest({ action: "book_return", order_id: ORDER, starts_at: "2026-12-14T10:00:00Z" })).toEqual({
    action: "book_return",
    orderId: ORDER,
    startsAt: "2026-12-14T10:00:00Z",
  });
  expect(readDisputeRequest({ action: "book_return", order_id: ORDER })).toEqual({ message: "Choose a collection time." });
  expect(OUTCOME_MESSAGES.too_late).toBe("Problems need reporting within 2 days of delivery.");
});

test("problems can be reported for 2 days after delivery", () => {
  const now = new Date("2026-12-12T09:00:00Z");
  expect(canOpenDispute("2026-12-10T10:00:00Z", now)).toBe(true);
  expect(canOpenDispute("2026-12-10T08:00:00Z", now)).toBe(false);
  expect(canOpenDispute(null, now)).toBe(false);
});

test("reporting a problem needs a reason, a description and a photo", async () => {
  await render(<ReportProblem />);

  await fireEvent.press(screen.getByRole("button", { name: "Damage not shown" }));
  await fireEvent.changeText(screen.getByLabelText("Describe the problem"), "There's a hole in the left sleeve.");
  await fireEvent.press(screen.getByRole("button", { name: "Send to the seller" }));

  expect(screen.getByText("Add at least one photo of the problem.")).toBeOnTheScreen();
  expect(openDispute).not.toHaveBeenCalled();
});

test("a parcel that didn't arrive can be reported without photos", async () => {
  await render(<ReportProblem />);

  await fireEvent.press(screen.getByRole("button", { name: "Didn't arrive" }));
  await fireEvent.changeText(screen.getByLabelText("Describe the problem"), "Tracking says delivered but nothing came.");
  await fireEvent.press(screen.getByRole("button", { name: "Send to the seller" }));

  expect(openDispute).toHaveBeenCalledWith("order-id", "didnt_arrive", "Tracking says delivered but nothing came.", []);
  expect(router.replace).toHaveBeenCalledWith("/dispute/order-id");
});

test("the buyer sees their problem and waits for the seller", async () => {
  await render(<DisputeScreen />);

  expect(await screen.findByText("Waiting for the seller to answer, within 2 days.")).toBeOnTheScreen();
  expect(screen.getByText("There's a hole in the left sleeve.")).toBeOnTheScreen();
  expect(screen.getByLabelText("Photo of the problem")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Ask RALE to decide" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Close, the problem is sorted" }));
  expect(actOnDispute).toHaveBeenCalledWith("order-id", { action: "withdraw" });
});

test("the seller can accept a return or offer a partial refund", async () => {
  mockUser.id = "seller-id";
  await render(<DisputeScreen />);

  expect(await screen.findByText("The buyer reported a problem. Answer within 2 days.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Offer a partial refund" }));
  await fireEvent.changeText(screen.getByLabelText("Partial refund, £"), "8");
  await fireEvent.press(screen.getByRole("button", { name: "Send offer" }));

  expect(actOnDispute).toHaveBeenCalledWith("order-id", { action: "partial_refund", amount_pence: 800 });
  expect(screen.queryByRole("button", { name: "Close, the problem is sorted" })).toBeNull();
});

test("the buyer can accept a partial refund or ask RALE to decide", async () => {
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "partial_offered", partial_refund_pence: 800 } });
  await render(<DisputeScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Accept £8 refund" }));
  expect(actOnDispute).toHaveBeenCalledWith("order-id", { action: "accept_partial" });
  await fireEvent.press(screen.getByRole("button", { name: "Ask RALE to decide" }));
  expect(actOnDispute).toHaveBeenCalledWith("order-id", { action: "escalate" });
});

test("a seller who didn't answer in time loses, and the buyer books the return courier", async () => {
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "return_due", seller_missed: true } });
  jest.mocked(getReturnSlots).mockResolvedValue({ ok: true, value: ["2026-12-14T10:00:00Z", "2026-12-14T12:00:00Z"] });
  jest.mocked(bookReturn).mockResolvedValue({ ok: true, value: null });
  await render(<DisputeScreen />);

  expect(await screen.findByText("The seller didn't answer within 2 days. You can return the piece and get the price and postage back.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Book the return courier" }));
  await fireEvent.press(await screen.findByRole("button", { name: "12pm to 2pm" }));
  await fireEvent.press(screen.getByRole("button", { name: "Book collection" }));

  expect(bookReturn).toHaveBeenCalledWith("order-id", "2026-12-14T12:00:00Z");
});

test("both sides see where a booked return is", async () => {
  jest.mocked(getDispute).mockResolvedValue({
    ok: true,
    value: { ...dispute, status: "return_due", return_shipment: { collection_starts_at: "2026-12-14T10:00:00Z", tracking: "collected" } },
  });
  await render(<DisputeScreen />);

  expect(await screen.findByText("Collected, on its way back to the seller.")).toBeOnTheScreen();
  expect(screen.getByText(/Monday 14 December, 10am to 12pm/)).toBeOnTheScreen();
});

test("a seller without an address is asked for one so the return can come back", async () => {
  mockUser.id = "seller-id";
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "return_due" } });
  jest.mocked(getSellerSettings).mockResolvedValue({ ok: true, value: NEW_SELLER_SETTINGS });
  await render(<DisputeScreen />);

  expect(await screen.findByText("Add the address the return comes back to, so the buyer can book the courier.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
});

test("after the return, the buyer has the price and postage back, and the seller pays the postage", async () => {
  const returned: Dispute = {
    ...dispute,
    status: "refunded",
    return_shipment: { collection_starts_at: "2026-12-14T10:00:00Z", tracking: "delivered" },
  };
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: returned });
  await render(<DisputeScreen />);
  expect(await screen.findByText("The piece is back with the seller, and you got the price and postage back.")).toBeOnTheScreen();

  mockUser.id = "seller-id";
  await render(<DisputeScreen />);
  expect(
    await screen.findByText("The piece is back with you. The buyer got the price and postage back, and the postage comes off your next payout."),
  ).toBeOnTheScreen();
});

test("the buyer is told to book the return within 10 days", async () => {
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "return_due", return_due_at: "2026-12-11T10:00:00Z" } });
  await render(<DisputeScreen />);

  expect(await screen.findByText(/Book the courier by 10am on Monday 21 December, or the dispute closes./)).toBeOnTheScreen();
});

test("a return not booked in time closes the dispute, and the seller is paid", async () => {
  mockUser.id = "seller-id";
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "return_not_booked", return_due_at: "2026-12-01T10:00:00Z" } });
  await render(<DisputeScreen />);

  expect(await screen.findByText("The buyer didn't book the return within 10 days, so the dispute closed and you'll be paid.")).toBeOnTheScreen();
});

test("when RALE rejects a claim, the seller is told they'll be paid and both see the reason", async () => {
  mockUser.id = "seller-id";
  jest.mocked(getDispute).mockResolvedValue({
    ok: true,
    value: { ...dispute, status: "rejected", decision: "rejected", decision_reason: "Photos show it arrived as described" },
  });
  await render(<DisputeScreen />);

  expect(await screen.findByText("RALE decided in your favour, so you'll be paid.")).toBeOnTheScreen();
  expect(screen.getByText("RALE's reason: Photos show it arrived as described")).toBeOnTheScreen();
});

test("when RALE decides a full refund, the buyer is told they get the price and postage back", async () => {
  jest.mocked(getDispute).mockResolvedValue({
    ok: true,
    value: { ...dispute, status: "refunded", decision: "full_refund", decision_reason: "Tracking shows no delivery" },
  });
  await render(<DisputeScreen />);

  expect(await screen.findByText("RALE decided you get the price and postage back.")).toBeOnTheScreen();
});
