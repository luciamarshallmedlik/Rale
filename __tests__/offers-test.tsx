import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import MakeOffer from "@/app/(app)/make-offer/[listingId]";
import OfferScreen from "@/app/(app)/offer/[id]";
import { addToBag } from "@/lib/bag";
import { getListing, type ListingDetail } from "@/lib/listings";
import { answerOffer, getOffer, makeOffer, type Offer, suggestedOffers } from "@/lib/offers";

import { OUTCOME_MESSAGES, readOfferRequest } from "../supabase/functions/offers/request";

let mockUserId = "buyer-id";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  getListing: jest.fn(),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/offers", () => ({ ...jest.requireActual("@/lib/offers"), answerOffer: jest.fn(), getOffer: jest.fn(), makeOffer: jest.fn() }));
jest.mock("@/lib/bag", () => ({ addToBag: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: mockUserId } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => ({ id: "offer-id", listingId: "scarf-id" }),
}));

const TIMERS = ["nextTick", "setImmediate", "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout", "queueMicrotask"] as const;

const offer: Offer = {
  id: "offer-id",
  listing_id: "scarf-id",
  buyer_id: "buyer-id",
  seller_id: "seller-id",
  amount_pence: 3000,
  counter_pence: null,
  status: "pending",
  expires_at: "2026-12-14T09:00:00Z",
  hold_until: null,
  listing: { title: "Silk scarf", price_pence: 4000, front_photo_path: null },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = "buyer-id";
  jest.useFakeTimers({ now: new Date("2026-12-12T09:00:00Z"), doNotFake: [...TIMERS] });
  jest.mocked(answerOffer).mockResolvedValue({ ok: true, value: null });
});
afterEach(() => {
  jest.useRealTimers();
});

test("suggested offers are about 10, 15 and 20 percent off, in whole pounds", () => {
  expect(suggestedOffers(4000)).toEqual([3600, 3400, 3200]);
  expect(suggestedOffers(150)).toEqual([100]);
});

test("the offers function only accepts a known action with sensible amounts", () => {
  const listing = "3f1c2b8a-1d2e-4f5a-9b6c-7d8e9f0a1b2c";
  expect(readOfferRequest({ action: "make", listing_id: listing, amount_pence: 3000 })).toEqual({ action: "make", listingId: listing, amountPence: 3000 });
  expect(readOfferRequest({ action: "make", listing_id: listing, amount_pence: 50 })).toEqual({ message: "Offer between £1 and £10,000." });
  expect(readOfferRequest({ action: "counter", offer_id: listing, counter_pence: 30.5 })).toEqual({ message: "Counter between £1 and £10,000." });
  expect(readOfferRequest({ action: "accept", offer_id: listing })).toEqual({ action: "accept", offerId: listing });
  expect(readOfferRequest({ action: "steal", offer_id: listing })).toEqual({ message: "action must be make, accept, counter or decline." });
  expect(OUTCOME_MESSAGES.too_low).toBe("That's below the lowest offer the seller will accept. Try a higher offer.");
});

test("a buyer picks a suggested amount, sends the offer and sees it", async () => {
  const listing: Partial<ListingDetail> = { id: "scarf-id", title: "Silk scarf", price_pence: 4000 };
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: { ...(listing as ListingDetail) } });
  jest.mocked(makeOffer).mockResolvedValue({ ok: true, value: "offer-id" });
  await render(<MakeOffer />);

  await fireEvent.press(await screen.findByRole("button", { name: "£34" }));
  await fireEvent.press(screen.getByRole("button", { name: "Send offer of £34" }));

  expect(makeOffer).toHaveBeenCalledWith("scarf-id", 3400);
  expect(router.replace).toHaveBeenCalledWith("/offer/offer-id");
});

test("an offer at or above the price isn't sent", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: { id: "scarf-id", title: "Silk scarf", price_pence: 4000 } as ListingDetail });
  await render(<MakeOffer />);

  await fireEvent.changeText(await screen.findByLabelText("Your own amount, £"), "40");
  await fireEvent.press(screen.getByRole("button", { name: "Send offer of £40" }));

  expect(await screen.findByText("Offers need to be below the price.")).toBeOnTheScreen();
  expect(makeOffer).not.toHaveBeenCalled();
});

test("the seller can accept, counter or decline, and a counter is sent", async () => {
  mockUserId = "seller-id";
  jest.mocked(getOffer).mockResolvedValue({ ok: true, value: offer });
  await render(<OfferScreen />);

  expect(await screen.findByText("Answer by 9am on Monday 14 December")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Accept" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Decline" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Counter" }));
  await fireEvent.changeText(screen.getByLabelText("Your counter, £"), "35");
  await fireEvent.press(screen.getByRole("button", { name: "Send counter" }));

  expect(answerOffer).toHaveBeenCalledWith("offer-id", "counter", 3500);
});

test("while the seller decides, the buyer waits and can't answer their own offer", async () => {
  jest.mocked(getOffer).mockResolvedValue({ ok: true, value: offer });
  await render(<OfferScreen />);

  expect(await screen.findByText("Waiting for the seller")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
});

test("the buyer can accept the seller's counter, but not counter back", async () => {
  jest.mocked(getOffer).mockResolvedValue({ ok: true, value: { ...offer, status: "countered", counter_pence: 3500 } });
  await render(<OfferScreen />);

  expect(await screen.findByText("The seller's counter to your £30")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Counter" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Accept" }));

  expect(answerOffer).toHaveBeenCalledWith("offer-id", "accept", undefined);
});

test("once accepted, the buyer can buy at the offer price", async () => {
  jest.mocked(getOffer).mockResolvedValue({ ok: true, value: { ...offer, status: "accepted", hold_until: "2026-12-13T09:00:00Z" } });
  jest.mocked(addToBag).mockResolvedValue({ ok: true, value: null });
  await render(<OfferScreen />);

  expect(await screen.findByText("Accepted. Held until 9am on Sunday 13 December")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Buy now for £30" }));

  expect(addToBag).toHaveBeenCalledWith("scarf-id");
  expect(router.push).toHaveBeenCalledWith("/bag");
});

test("an offer nobody answered in time shows as expired", async () => {
  jest.mocked(getOffer).mockResolvedValue({ ok: true, value: { ...offer, expires_at: "2026-12-12T08:00:00Z" } });
  await render(<OfferScreen />);

  expect(await screen.findByText("Expired")).toBeOnTheScreen();
  expect(screen.getByText("You can still buy it at the listed price, or make a new offer.")).toBeOnTheScreen();
});
