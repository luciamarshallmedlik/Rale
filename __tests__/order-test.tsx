import { fireEvent, render, screen } from "@testing-library/react-native";

import { router } from "expo-router";

import OrderScreen from "@/app/(app)/order/[id]";
import { getOrder, openPaymentPage, type Order, payForRequest } from "@/lib/checkout";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/checkout", () => ({
  ...jest.requireActual("@/lib/checkout"),
  getOrder: jest.fn(),
  openPaymentPage: jest.fn(),
  payForRequest: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: "order-id" }),
}));

const order: Order = {
  id: "order-id",
  order_number: "RALE20481",
  status: "placed",
  delivery_speed: "standard",
  items_pence: 4000,
  postage_pence: 499,
  fee_pence: 270,
  total_pence: 4769,
  arrives_on: "2026-12-10",
  unavailable_titles: [],
  confirm_by: null,
  pay_by: null,
  from_business: false,
  shipment: null,
  dispute: null,
  change_of_mind_return: null,
  order_items: [
    { listing_id: "beanie", title: "Mohair beanie", price_pence: 2400 },
    { listing_id: "scarf", title: "Silk scarf", price_pence: 1600 },
  ],
};

// Only the clock is fixed, so deadlines in these orders are still ahead.
const TIMERS = ["nextTick", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "queueMicrotask"] as const;
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date("2026-12-12T09:00:00Z"), doNotFake: [...TIMERS] });
});
afterEach(() => {
  jest.useRealTimers();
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

test("after sending a request I'm told when the seller has to answer by", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "requested", delivery_speed: "next_day", confirm_by: "2026-12-12T13:00:00Z" } });
  await render(<OrderScreen />);

  expect(await screen.findByText("Request sent")).toBeOnTheScreen();
  expect(screen.getByText(/The seller has until 1pm on Saturday 12 December to accept next day delivery/)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Pay/ })).toBeNull();
});

test("once the seller accepts, I can pay before the time runs out", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "accepted", delivery_speed: "next_day", pay_by: "2026-12-12T10:00:00Z" } });
  jest.mocked(payForRequest).mockResolvedValue({ ok: true, value: "https://checkout.stripe.test/pay" });
  await render(<OrderScreen />);

  expect(await screen.findByText(/Pay by 10am on Saturday 12 December to place your order/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Pay £47.69" }));

  expect(payForRequest).toHaveBeenCalledWith("order-id");
  expect(openPaymentPage).toHaveBeenCalledWith("https://checkout.stripe.test/pay", "order-id");
});

test("a declined request tells me I wasn't charged and can choose standard", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "declined", delivery_speed: "same_day" } });
  await render(<OrderScreen />);

  expect(await screen.findByText("The seller can't send it same day. You haven't been charged, and you can check out with standard delivery instead.")).toBeOnTheScreen();
});

test("an accepted request not paid in time isn't going ahead", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "accepted", delivery_speed: "next_day", pay_by: "2026-12-12T08:00:00Z" } });
  await render(<OrderScreen />);

  expect(await screen.findByText("Not going ahead")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Pay/ })).toBeNull();
});

test("a request the seller never answered says so, once its time has lapsed", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "lapsed", delivery_speed: "next_day", pay_by: null } });
  await render(<OrderScreen />);

  expect(await screen.findByText(/The seller didn't answer in time/)).toBeOnTheScreen();
});

test("an order the seller didn't confirm in time says it was cancelled and refunded", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, status: "cancelled" } });
  await render(<OrderScreen />);

  expect(await screen.findByText("Order cancelled")).toBeOnTheScreen();
  expect(screen.getByText(/so we cancelled it and refunded you in full/)).toBeOnTheScreen();
});

test("a placed order shows where the parcel is", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, shipment: { method: "collection", tracking: "collected", delivered_at: null } } });
  await render(<OrderScreen />);

  expect(await screen.findByLabelText("Tracking: Collected")).toBeOnTheScreen();
  expect(screen.getByText("Collection booked")).toBeOnTheScreen();
});

test("a failed delivery shows on the tracking", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, shipment: { method: "drop_off", tracking: "failed", delivered_at: null } } });
  await render(<OrderScreen />);

  expect(await screen.findByText("Delivery failed")).toBeOnTheScreen();
  expect(screen.getByText("Awaiting drop off")).toBeOnTheScreen();
});

test("a delivered order can have a problem reported within 2 days", async () => {
  jest.mocked(getOrder).mockResolvedValue({
    ok: true,
    value: { ...order, shipment: { method: "collection", tracking: "delivered", delivered_at: "2026-12-11T15:00:00Z" } },
  });
  await render(<OrderScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Report a problem" }));
  expect(router.push).toHaveBeenCalledWith("/report-problem/order-id");
});

test("after 2 days a problem can't be reported", async () => {
  jest.mocked(getOrder).mockResolvedValue({
    ok: true,
    value: { ...order, shipment: { method: "collection", tracking: "delivered", delivered_at: "2026-12-10T08:00:00Z" } },
  });
  await render(<OrderScreen />);

  expect(await screen.findByText("Delivered")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Report a problem" })).toBeNull();
});

test("an order with a reported problem links to it", async () => {
  jest.mocked(getOrder).mockResolvedValue({ ok: true, value: { ...order, dispute: { status: "awaiting_seller" } } });
  await render(<OrderScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "View the problem you reported" }));
  expect(router.push).toHaveBeenCalledWith("/dispute/order-id");
});

test("an order from a business seller can be returned for a change of mind within 14 days", async () => {
  jest.mocked(getOrder).mockResolvedValue({
    ok: true,
    value: { ...order, from_business: true, shipment: { method: "collection", tracking: "delivered", delivered_at: "2026-12-05T15:00:00Z" } },
  });
  await render(<OrderScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Return for a change of mind" }));
  expect(router.push).toHaveBeenCalledWith("/return/order-id");
  expect(screen.queryByRole("button", { name: "Report a problem" })).toBeNull();
});
