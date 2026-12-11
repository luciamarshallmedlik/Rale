import { render, screen } from "@testing-library/react-native";

import OrderScreen from "@/app/(app)/order/[id]";
import { getOrder, type Order } from "@/lib/checkout";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/checkout", () => ({ ...jest.requireActual("@/lib/checkout"), getOrder: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: "order-id" }),
}));

const order: Order = {
  id: "order-id",
  order_number: "RALE20481",
  status: "placed",
  items_pence: 4000,
  postage_pence: 499,
  fee_pence: 270,
  total_pence: 4769,
  arrives_on: "2026-12-10",
  unavailable_titles: [],
  order_items: [
    { listing_id: "beanie", title: "Mohair beanie", price_pence: 2400 },
    { listing_id: "scarf", title: "Silk scarf", price_pence: 1600 },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
});

test("after paying I see Order placed, the order number, the arrival date and a receipt", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: order });
  await render(<OrderScreen />);

  expect(await screen.findByRole("header", { name: "Order placed" })).toBeOnTheScreen();
  expect(screen.getByText("Order RALE20481. Arrives Thursday 10 December.")).toBeOnTheScreen();
  for (const line of ["Mohair beanie", "Silk scarf", "Postage", "Buyer protection fee", "£4.99", "£2.70", "£47.69"]) {
    expect(screen.getByText(line)).toBeOnTheScreen();
  }
});

test("while Stripe confirms the payment, I'm told it's being confirmed", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "awaiting_payment" } });
  await render(<OrderScreen />);

  expect(await screen.findByText("Confirming your payment…")).toBeOnTheScreen();
});

test("if a piece sold before my payment went through, I'm told which and that I wasn't charged", async () => {
  jest.mocked(getOrder).mockResolvedValue({
    ok: true,
    value: { ...order, status: "payment_failed", unavailable_titles: ["Silk scarf"] },
  });
  await render(<OrderScreen />);

  expect(await screen.findByRole("header", { name: "Payment didn't go through" })).toBeOnTheScreen();
  expect(screen.getByText("Silk scarf sold before your payment went through. You haven't been charged.")).toBeOnTheScreen();
});
