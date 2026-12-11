import { render, screen } from "@testing-library/react-native";

import SaleScreen from "@/app/(app)/sale/[id]";
import { getSale, type Sale } from "@/lib/notifications";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/notifications", () => ({ ...jest.requireActual("@/lib/notifications"), getSale: jest.fn() }));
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
  order_items: [
    { listing_id: "a", title: "Pink taffeta shorts", price_pence: 700 },
    { listing_id: "b", title: "Cocoon midi skirt", price_pence: 2400 },
  ],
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

test("a same day sale says it switches to next day if not confirmed in time", async () => {
  jest.mocked(getSale).mockResolvedValue({ ok: true, value: { ...sale, delivery_speed: "same_day" } });
  await render(<SaleScreen />);

  expect(
    await screen.findByText("Book a collection or choose to drop it off in time to keep it same day. Otherwise it switches to next day."),
  ).toBeOnTheScreen();
});
