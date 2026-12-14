import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Checkout from "@/app/(app)/checkout/[sellerId]";
import { type BagItem, getBag } from "@/lib/bag";
import { getLastAddress, sameDayOpen, sendRequest, startCheckout } from "@/lib/checkout";
import { getPostagePrices } from "@/lib/listings";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/bag", () => ({ ...jest.requireActual("@/lib/bag"), getBag: jest.fn() }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), getPostagePrices: jest.fn() }));
jest.mock("@/lib/checkout", () => ({
  ...jest.requireActual("@/lib/checkout"),
  getLastAddress: jest.fn(),
  sendRequest: jest.fn(),
  startCheckout: jest.fn(),
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "buyer-id" } } }) }));
let mockParams: { sellerId: string; speed?: string } = { sellerId: "hattie-id" };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-linking", () => ({ createURL: () => "rale://" }));
jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));

function piece(overrides: Partial<BagItem>): BagItem {
  return {
    listing_id: "beanie",
    added_at: "2026-12-09T10:00:00Z",
    title: "Mohair beanie",
    price_pence: 2400,
    size: "One size",
    front_photo_path: null,
    delivery_speeds: ["same_day", "next_day", "standard"],
    seller_id: "hattie-id",
    seller_username: "hattie",
    seller_display_name: "Hattie Blake",
    seller_avatar_path: null,
    seller_is_brand: false,
    available: true,
    ...overrides,
  };
}

const beanie = piece({});
const scarf = piece({ listing_id: "scarf", title: "Silk scarf", price_pence: 1600, delivery_speeds: ["next_day", "standard"] });
const sold = piece({ listing_id: "sold", title: "Sold coat", available: false });
const otherSeller = piece({ listing_id: "flats", title: "Red ballet flats", seller_id: "rosa-id", seller_display_name: "Rosa" });
const address = { name: "Maya Okafor", address: "12 Mare Street", town: "London", postcode: "e83pn" };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { sellerId: "hattie-id" };
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [beanie, scarf, sold, otherSeller] });
  jest.mocked(getPostagePrices).mockResolvedValue({ ok: true, value: { same_day: 799, next_day: 499, standard: 350 } });
  jest.mocked(getLastAddress).mockResolvedValue(address);
});

test("checkout opens on the delivery speed I chose in my bag", async () => {
  mockParams = { sellerId: "hattie-id", speed: "standard" };
  await render(<Checkout />);

  expect(await screen.findByRole("button", { name: "Standard · £3.50" })).toBeSelected();
});

test("checkout offers only the speeds every piece from this seller offers, and fills in my last address", async () => {
  await render(<Checkout />);

  expect(await screen.findByText("2 pieces from Hattie Blake")).toBeOnTheScreen();
  expect(screen.getByLabelText("Full name")).toHaveDisplayValue("Maya Okafor");
  expect(screen.getByRole("button", { name: "Next day · £4.99" })).toBeSelected();
  expect(screen.getByRole("button", { name: "Standard · £3.50" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Same day/ })).toBeNull();
});

test("I see the server's items, postage, fee and total before paying, and the app never sends a price", async () => {
  jest.mocked(startCheckout).mockResolvedValue({
    ok: true,
    value: {
      orderId: "order-id",
      checkoutUrl: "https://checkout.stripe.test/pay",
      isRequest: false,
      itemsPence: 4000,
      postagePence: 350,
      feePence: 270,
      totalPence: 4620,
      arrivesOn: "2026-12-12",
    },
  });
  await render(<Checkout />);

  await fireEvent.press(await screen.findByRole("button", { name: "Standard · £3.50" }));
  await fireEvent.press(screen.getByRole("button", { name: "Review order" }));

  expect(startCheckout).toHaveBeenCalledWith({
    listingIds: ["beanie", "scarf"],
    deliverySpeed: "standard",
    address,
    returnUrl: "rale://",
  });
  expect(await screen.findByText("Arrives Saturday 12 December")).toBeOnTheScreen();
  expect(screen.getByText("Maya Okafor, 12 Mare Street, London, E8 3PN")).toBeOnTheScreen();
  expect(screen.getByText("£3.50")).toBeOnTheScreen();
  expect(screen.getByText("Buyer protection fee")).toBeOnTheScreen();
  expect(screen.getByText("£2.70")).toBeOnTheScreen();
  expect(screen.getByText("£46.20")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Pay £46.20" })).toBeOnTheScreen();
});

test("if a piece sold since I opened checkout, I'm told which one", async () => {
  jest.mocked(startCheckout).mockResolvedValue({
    ok: false,
    problem: { message: "Some pieces are no longer available.", unavailable: ["Silk scarf"] },
  });
  await render(<Checkout />);

  await fireEvent.press(await screen.findByRole("button", { name: "Review order" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Some pieces are no longer available. Silk scarf.");
  expect(screen.queryByRole("button", { name: /^Pay/ })).toBeNull();
});

test("the app stops offering same day at 2pm London time", () => {
  expect(sameDayOpen(new Date("2026-12-10T13:59:00Z"))).toBe(true);
  expect(sameDayOpen(new Date("2026-12-10T14:00:00Z"))).toBe(false);
});

test("next day sends the seller a request instead of paying, then shows my order", async () => {
  jest.mocked(startCheckout).mockResolvedValue({
    ok: true,
    value: {
      orderId: "order-id",
      checkoutUrl: null,
      isRequest: true,
      itemsPence: 4000,
      postagePence: 499,
      feePence: 270,
      totalPence: 4769,
      arrivesOn: "2026-12-12",
    },
  });
  jest.mocked(sendRequest).mockResolvedValue({ ok: true, value: null });
  await render(<Checkout />);

  await fireEvent.press(await screen.findByRole("button", { name: "Review order" }));

  expect(await screen.findByText(/needs to accept next day delivery first/)).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Pay/ })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Send request" }));

  expect(sendRequest).toHaveBeenCalledWith("order-id");
  expect(router.replace).toHaveBeenCalledWith("/order/order-id");
});
