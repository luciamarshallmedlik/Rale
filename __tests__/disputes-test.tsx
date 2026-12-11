import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import DisputeScreen from "@/app/(app)/dispute/[orderId]";
import ReportProblem from "@/app/(app)/report-problem/[orderId]";
import { actOnDispute, canOpenDispute, type Dispute, getDispute, openDispute } from "@/lib/disputes";

import { OUTCOME_MESSAGES, readDisputeRequest } from "../supabase/functions/disputes/request";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/disputes", () => ({
  ...jest.requireActual("@/lib/disputes"),
  getDispute: jest.fn(),
  openDispute: jest.fn(),
  actOnDispute: jest.fn(),
  disputePhotoUrls: async (paths: string[]) => paths.map((path) => `https://photos.test/${path}`),
}));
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

test("a seller who didn't answer in time loses, and the buyer is told", async () => {
  jest.mocked(getDispute).mockResolvedValue({ ok: true, value: { ...dispute, status: "return_due", seller_missed: true } });
  await render(<DisputeScreen />);

  expect(await screen.findByText("The seller didn't answer within 2 days. You can return the piece for a full refund.")).toBeOnTheScreen();
});
