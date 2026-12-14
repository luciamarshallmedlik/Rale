import { fireEvent, render, screen } from "@testing-library/react-native";

import SaleScreen from "@/app/(app)/sale/[id]";
import { arrangeDelivery, declineRequest, getCollectionChoices } from "@/lib/delivery";
import { getSale, type Sale } from "@/lib/notifications";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/notifications", () => ({ ...jest.requireActual("@/lib/notifications"), getSale: jest.fn() }));
jest.mock("@/lib/delivery", () => ({
  ...jest.requireActual("@/lib/delivery"),
  arrangeDelivery: jest.fn(),
  declineRequest: jest.fn(),
  getCollectionChoices: jest.fn(),
}));
jest.mock("react-native-qrcode-svg", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return ({ value }: { value: string }) => <Text>QR code for {value}</Text>;
});

// Only the clock is fixed, so the sale's deadline is always still ahead.
const TIMERS = ["nextTick", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "queueMicrotask"] as const;
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date("2026-12-12T09:00:00Z"), doNotFake: [...TIMERS] });
});
afterEach(() => {
  jest.useRealTimers();
});
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "order-id" }),
}));

const sale: Sale = {
  id: "order-id",
  order_number: "RALE20002",
  status: "placed",
  items_pence: 3100,
  delivery_speed: "next_day",
  delivery_town: "London",
  delivery_postcode: "E8 3PN",
  arrives_on: "2026-12-12",
  confirm_by: "2026-12-13T10:00:00Z",
  pay_by: null,
  order_items: [
    { listing_id: "a", title: "Pink taffeta shorts", price_pence: 700 },
    { listing_id: "b", title: "Cocoon midi skirt", price_pence: 2400 },
  ],
  shipment: null,
  dispute: null,
  change_of_mind_return: null,
};

test("a seller sees what sold, their payout, where it's going and when to confirm by", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: sale });
  await render(<SaleScreen />);

  expect(await screen.findByText("Confirm by 10am on Sunday 13 December")).toBeOnTheScreen();
  expect(screen.getByText("Book a collection or choose to drop it off by then. Otherwise the order is cancelled and the buyer refunded.")).toBeOnTheScreen();
  expect(screen.getByText("Order RALE20002")).toBeOnTheScreen();
  expect(screen.getByText("Cocoon midi skirt")).toBeOnTheScreen();
  expect(screen.getByText("£31")).toBeOnTheScreen();
  expect(screen.getByText("Next day to London, E8 3PN")).toBeOnTheScreen();
});

test("a same day or next day request asks the seller to accept by booking, or to decline", async () => {
  jest.mocked(getSale)
    .mockResolvedValueOnce({ ok: true, value: { ...sale, status: "requested" } })
    .mockResolvedValueOnce({ ok: true, value: { ...sale, status: "declined" } });
  jest.mocked(declineRequest).mockResolvedValue({ ok: true, value: null });
  await render(<SaleScreen />);

  expect(await screen.findByText("Answer by 10am on Sunday 13 December")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Book a collection" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Decline request" }));

  expect(declineRequest).toHaveBeenCalledWith("order-id");
  expect(await screen.findByText("You declined this request.")).toBeOnTheScreen();
});

test("once a request is accepted, the seller waits for the buyer to pay", async () => {
  jest.mocked(getSale).mockResolvedValue({
    ok: true,
    value: {
      ...sale,
      status: "accepted",
      pay_by: "2026-12-12T10:00:00Z",
      shipment: { method: "drop_off", collection_starts_at: null, drop_off_by: "2026-12-13", courier_reference: "CS1234567890", tracking: "booked" as const },
    },
  });
  await render(<SaleScreen />);

  expect(await screen.findByText("You accepted. The buyer has until 10am on Saturday 12 December to pay, and we'll tell you when they do.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Decline request" })).toBeNull();
});

test("the seller books a 2-hour collection window, and then sees the courier's code", async () => {
  jest.mocked(getSale)
    .mockResolvedValueOnce({ ok: true, value: sale })
    .mockResolvedValueOnce({
      ok: true,
      value: {
        ...sale,
        shipment: { method: "collection", collection_starts_at: "2026-12-12T14:00:00Z", drop_off_by: null, courier_reference: "CS1234567890", tracking: "booked" as const },
      },
    });
  jest.mocked(getCollectionChoices).mockResolvedValue({
    ok: true,
    value: { slots: ["2026-12-12T12:00:00Z", "2026-12-12T14:00:00Z", "2026-12-13T08:00:00Z"], hasCollectionAddress: true },
  });
  jest.mocked(arrangeDelivery).mockResolvedValue({ ok: true, value: null });
  await render(<SaleScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Book a collection" }));
  expect(await screen.findByText("Saturday 12 December")).toBeOnTheScreen();
  expect(screen.getByText("Sunday 13 December")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "2pm to 4pm" }));
  await fireEvent.press(screen.getByRole("button", { name: "Book collection" }));

  expect(arrangeDelivery).toHaveBeenCalledWith("order-id", "2026-12-12T14:00:00Z");
  expect(await screen.findByLabelText("Tracking: Collection booked")).toBeOnTheScreen();
  expect(screen.getAllByText("Collection booked")).toHaveLength(2);
  expect(screen.getByText("Saturday 12 December, 2pm to 4pm. Have the parcel ready and show the courier this code.")).toBeOnTheScreen();
  expect(screen.getByText("QR code for CS1234567890")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Book a collection" })).toBeNull();
});

test("the seller can choose to drop it off", async () => {
  jest.mocked(getSale)
    .mockResolvedValueOnce({ ok: true, value: sale })
    .mockResolvedValueOnce({
      ok: true,
      value: { ...sale, shipment: { method: "drop_off", collection_starts_at: null, drop_off_by: "2026-12-13", courier_reference: "CS1234567890", tracking: "booked" as const } },
    });
  jest.mocked(arrangeDelivery).mockResolvedValue({ ok: true, value: null });
  await render(<SaleScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "I'll drop it off" }));

  expect(arrangeDelivery).toHaveBeenCalledWith("order-id", null);
  expect(await screen.findByText("Take it to a CitySprint service centre by Sunday 13 December and show them this code.")).toBeOnTheScreen();
});

test("a seller with no collection address is asked for one before choosing a time", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: sale });
  jest.mocked(getCollectionChoices).mockResolvedValue({ ok: true, value: { slots: ["2026-12-12T12:00:00Z"], hasCollectionAddress: false } });
  await render(<SaleScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Book a collection" }));

  expect(await screen.findByText("Add the address couriers collect from.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "12pm to 2pm" })).toBeNull();
});

test("the server's reason is shown when booking fails", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: sale });
  jest.mocked(arrangeDelivery).mockResolvedValue({ ok: false, message: "The deadline to confirm this sale has passed." });
  await render(<SaleScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "I'll drop it off" }));

  expect(await screen.findByText("The deadline to confirm this sale has passed.")).toBeOnTheScreen();
});

test("once the deadline has passed, the seller can't arrange delivery", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: { ...sale, confirm_by: "2026-12-12T08:00:00Z" } });
  await render(<SaleScreen />);

  expect(await screen.findByText("The deadline to confirm this sale has passed.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Book a collection" })).toBeNull();
});

test("a sale cancelled for missing the deadline tells the seller the pieces are back on sale", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: { ...sale, status: "cancelled" } });
  await render(<SaleScreen />);

  expect(await screen.findByText(/cancelled because it wasn't confirmed in time/)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Book a collection" })).toBeNull();
});

test("once the courier has the parcel, the seller sees tracking instead of the code", async () => {
  jest.mocked(getSale).mockResolvedValue({
    ok: true,
    value: {
      ...sale,
      shipment: { method: "drop_off", collection_starts_at: null, drop_off_by: "2026-12-13", courier_reference: "CS1234567890", tracking: "out_for_delivery" },
    },
  });
  await render(<SaleScreen />);

  expect(await screen.findByLabelText("Tracking: Out for delivery")).toBeOnTheScreen();
  expect(screen.queryByText("CS1234567890")).toBeNull();
});
