import { fireEvent, render, screen } from "@testing-library/react-native";

import DisputesScreen from "@/app/admin/disputes";
import { decideDispute, type EscalatedDispute, getEscalatedDisputes } from "@/lib/admin";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/admin", () => ({ ...jest.requireActual("@/lib/admin"), getEscalatedDisputes: jest.fn(), decideDispute: jest.fn() }));

const dispute: EscalatedDispute = {
  order_id: "order-id",
  order_number: "R1001",
  buyer_username: "maya",
  seller_username: "hattie",
  reason: "undisclosed_damage",
  description: "There's a hole in the sleeve",
  photo_paths: [],
  seller_reply: "It was perfect when I posted it",
  seller_photo_paths: [],
  partial_refund_pence: 0,
  items_pence: 4000,
  postage_pence: 350,
  titles: ["Velvet blazer"],
  escalated_at: "2026-12-11T10:00:00Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getEscalatedDisputes).mockResolvedValue({ ok: true, value: [dispute] });
  jest.mocked(decideDispute).mockResolvedValue({ ok: true, value: null });
});

test("an admin sees both sides and decides a full refund, which explains the money", async () => {
  await render(<DisputesScreen />);

  expect(await screen.findByText(/There's a hole in the sleeve/)).toBeOnTheScreen();
  expect(screen.getByText(/It was perfect when I posted it/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Full refund" }));
  expect(screen.getByText(/The buyer gets £43.50 back \(price and postage, not the fee\)/)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Reason both sides will see"), "The photos show damage");
  await fireEvent.press(screen.getByRole("button", { name: "Send decision" }));

  expect(decideDispute).toHaveBeenCalledWith("order-id", "full_refund", "The photos show damage", undefined);
});

test("a partial refund needs an amount in pounds", async () => {
  await render(<DisputesScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Partial refund" }));
  await fireEvent.changeText(screen.getByLabelText("Reason both sides will see"), "Small mark");
  await fireEvent.press(screen.getByRole("button", { name: "Send decision" }));
  expect(screen.getByText("Enter the partial refund in pounds, like 12.50.")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Refund, £ (up to £40)"), "12.50");
  await fireEvent.press(screen.getByRole("button", { name: "Send decision" }));
  expect(decideDispute).toHaveBeenCalledWith("order-id", "partial_refund", "Small mark", 1250);
});

test("a decision needs a reason", async () => {
  await render(<DisputesScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Claim rejected" }));
  await fireEvent.press(screen.getByRole("button", { name: "Send decision" }));

  expect(screen.getByText("Write the reason. Both the buyer and the seller see it.")).toBeOnTheScreen();
  expect(decideDispute).not.toHaveBeenCalled();
});
