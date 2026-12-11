import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import ReturnScreen from "@/app/(app)/return/[orderId]";
import SellerKindScreen from "@/app/(app)/seller-kind";
import { getPostagePrices } from "@/lib/listings";
import { canReturnForChangeOfMind, changeOfMindRefund, getReturnDetails, requestChangeOfMindReturn, type ReturnDetails } from "@/lib/returns";
import { setSellerKind } from "@/lib/seller";

import { readDisputeRequest } from "../supabase/functions/disputes/request";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/returns", () => ({
  ...jest.requireActual("@/lib/returns"),
  getReturnDetails: jest.fn(),
  requestChangeOfMindReturn: jest.fn(),
}));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), getPostagePrices: jest.fn() }));
jest.mock("@/lib/seller", () => ({ ...jest.requireActual("@/lib/seller"), setSellerKind: jest.fn(), getSellerSettings: jest.fn() }));
const mockRefreshProfile = jest.fn();
const mockUser = { id: "buyer-id" };
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: mockUser }, refreshProfile: mockRefreshProfile }) }));
const mockParams: { orderId: string; confirm?: string } = { orderId: "order-id" };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const ORDER = "6f9619ff-8b86-4d01-b42d-00cf4fc964ff";
const details: ReturnDetails = {
  id: "order-id",
  order_number: "RALE20481",
  buyer_id: "buyer-id",
  seller_id: "seller-id",
  postage_pence: 350,
  from_business: true,
  shipment: { delivered_at: "2026-12-10T10:00:00Z" },
  dispute: null,
  order_items: [
    { listing_id: "coat", title: "Wool coat", price_pence: 6000, listing: { no_change_of_mind_return: false } },
    { listing_id: "scarf", title: "Silk scarf", price_pence: 2000, listing: { no_change_of_mind_return: false } },
    { listing_id: "earrings", title: "Gold hoops", price_pence: 1500, listing: { no_change_of_mind_return: true } },
  ],
  change_of_mind_return: null,
  return_shipment: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.id = "buyer-id";
  jest.mocked(getReturnDetails).mockResolvedValue({ ok: true, value: details });
  jest.mocked(getPostagePrices).mockResolvedValue({ ok: true, value: { same_day: 799, next_day: 499, standard: 350 } });
  jest.mocked(requestChangeOfMindReturn).mockResolvedValue({ ok: true, value: null });
  jest.mocked(setSellerKind).mockResolvedValue({ ok: true, value: null });
  delete mockParams.confirm;
});

test("a seller RALE asked to check confirms how they sell", async () => {
  mockParams.confirm = "1";
  await render(<SellerKindScreen />);

  expect(screen.getByRole("header", { name: "Confirm how you sell" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("radio", { name: /An individual/ }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(setSellerKind).toHaveBeenCalledWith("individual");
});

test("a seller says once whether they're an individual or a business", async () => {
  await render(<SellerKindScreen />);

  expect(screen.getByText(/Clearing out your own wardrobe isn't a business/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("radio", { name: /A business/ }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(setSellerKind).toHaveBeenCalledWith("business");
  expect(mockRefreshProfile).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/sell");
});

test("change of mind returns last 14 days after delivery, from business sellers only", () => {
  const now = new Date("2026-12-24T09:00:00Z");
  expect(canReturnForChangeOfMind(true, "2026-12-10T10:00:00Z", now)).toBe(true);
  expect(canReturnForChangeOfMind(true, "2026-12-10T08:00:00Z", now)).toBe(false);
  expect(canReturnForChangeOfMind(false, "2026-12-20T10:00:00Z", now)).toBe(false);
  expect(canReturnForChangeOfMind(true, null, now)).toBe(false);
});

test("the refund is the pieces, plus original postage only when everything goes back, less return postage", () => {
  expect(changeOfMindRefund(2000, false, 350, 350)).toBe(1650);
  expect(changeOfMindRefund(9500, true, 350, 350)).toBe(9500);
});

test("the buyer chooses pieces to return and sees the refund before asking", async () => {
  await render(<ReturnScreen />);

  expect(await screen.findByText("Gold hoops can't be returned for a change of mind, by law.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /Gold hoops/ })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Silk scarf, £20" }));

  expect(screen.getByText("£16.50")).toBeOnTheScreen();
  expect(screen.getByText("Original postage is refunded only when everything goes back.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Ask to return" }));
  expect(requestChangeOfMindReturn).toHaveBeenCalledWith("order-id", ["scarf"]);
});

test("once asked, the buyer sees what's going back and books the courier", async () => {
  jest.mocked(getReturnDetails).mockResolvedValue({
    ok: true,
    value: {
      ...details,
      change_of_mind_return: {
        listing_ids: ["scarf"],
        items_pence: 2000,
        postage_refund_pence: 0,
        return_postage_pence: 350,
        refund_pence: 1650,
        status: "requested",
      },
    },
  });
  await render(<ReturnScreen />);

  expect(await screen.findByText("You're returning these. You're refunded once they're back with the seller.")).toBeOnTheScreen();
  expect(screen.getByText("Silk scarf")).toBeOnTheScreen();
  expect(screen.getByText("£16.50")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Book the return courier" })).toBeOnTheScreen();
});

test("the server only accepts a return with pieces chosen", () => {
  expect(readDisputeRequest({ action: "request_return", order_id: ORDER, listing_ids: [ORDER] })).toEqual({
    action: "request_return",
    orderId: ORDER,
    listingIds: [ORDER],
  });
  expect(readDisputeRequest({ action: "request_return", order_id: ORDER, listing_ids: [] })).toEqual({ message: "Choose the pieces to return." });
});
