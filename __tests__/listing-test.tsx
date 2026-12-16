import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";

import ListingScreen from "@/app/(app)/listing/[id]";
import { addToBag, isInBag } from "@/lib/bag";
import { recordListingView } from "@/lib/seller";
import { getListing, getMoreLikeThis, getPostagePrices, type ListingDetail } from "@/lib/listings";
import { startConversation } from "@/lib/messages";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/seller", () => ({ ...jest.requireActual("@/lib/seller"), recordListingView: jest.fn() }));

const mockToggleSave = jest.fn();
let mockSavedIds = new Set<string>();

const blouse: ListingDetail = {
  id: "blouse-id",
  seller_id: "seller-id",
  status: "live",
  title: "Frill collar pink blouse",
  brand_id: 2,
  category: "Shirts and blouses",
  size: "12",
  colours: ["Pink"],
  fabric: "Cotton",
  condition: "Very good",
  description: "Worn twice.",
  price_pence: 1050,
  delivery_speeds: ["next_day", "standard"],
  front_photo_path: "seller-id/front.jpg",
  back_photo_path: "seller-id/back.jpg",
  created_at: "2026-12-01T10:00:00Z",
  published_at: "2026-12-01T10:00:00Z",
  brand: { name: "Arket" },
  no_change_of_mind_return: false,
  seller: { username: "maya", display_name: "Maya Okafor", avatar_path: null, is_verified_brand: false, seller_kind: "individual" },
  removed_at: null,
  brand_tag: null,
};

jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  getListing: jest.fn(),
  getMoreLikeThis: jest.fn(),
  getPostagePrices: jest.fn(),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("@/lib/saved", () => ({
  useSavedIds: () => ({ savedIds: mockSavedIds, toggleSave: mockToggleSave, error: null }),
}));
jest.mock("@/lib/bag", () => ({ addToBag: jest.fn(), isInBag: jest.fn() }));
let mockUserId = "buyer-id";
jest.mock("@/lib/messages", () => ({ startConversation: jest.fn() }));
jest.mock("@/lib/rules", () => ({ getRules: jest.fn() }));
jest.mock("@/lib/occasions", () => ({ getOccasions: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: mockUserId } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "blouse-id" }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSavedIds = new Set();
  mockUserId = "buyer-id";
  jest.mocked(isInBag).mockResolvedValue({ ok: true, value: false });
  jest.mocked(addToBag).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getPostagePrices).mockResolvedValue({ ok: true, value: { same_day: 799, next_day: 499, standard: 350 } });
  jest.mocked(getMoreLikeThis).mockResolvedValue({ ok: true, value: [] });
});

test("the listing page shows the photos, details, seller and postage for the speeds offered", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("header", { name: "Frill collar pink blouse" })).toBeOnTheScreen();
  expect(screen.getByLabelText("Front of Frill collar pink blouse")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Show back" }));
  expect(screen.getByLabelText("Back of Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByText("£10.50")).toBeOnTheScreen();
  for (const detail of ["12", "Arket", "Very good", "Pink", "Cotton", "Worn twice."]) {
    expect(screen.getByText(detail)).toBeOnTheScreen();
  }
  expect(screen.getByLabelText("Sold by Maya Okafor")).toBeOnTheScreen();
  expect(screen.getByText("£4.99")).toBeOnTheScreen();
  expect(screen.getByText("£3.50")).toBeOnTheScreen();
  expect(screen.getByText("Standard Shipping")).toBeOnTheScreen();
  expect(screen.queryByText("Same day")).toBeNull();
});

test("I can save a piece from its page", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Save" }));

  expect(mockToggleSave).toHaveBeenCalledWith("blouse-id");
});

test("a saved piece shows as saved", async () => {
  mockSavedIds = new Set(["blouse-id"]);
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("button", { name: "Saved" })).toBeOnTheScreen();
});

test("a sold piece is marked Sold", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: { ...blouse, status: "sold" } });
  await render(<ListingScreen />);

  expect(await screen.findByText("Sold")).toBeOnTheScreen();
});

test("More like this shows similar pieces", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  jest.mocked(getMoreLikeThis).mockResolvedValue({
    ok: true,
    value: [{ ...blouse, id: "other-id", title: "Pink cotton shirt", price_pence: 1200 }],
  });
  await render(<ListingScreen />);

  expect(await screen.findByText("More like this")).toBeOnTheScreen();
  expect(screen.getByText("Pink cotton shirt")).toBeOnTheScreen();
});

test("a listing nobody can see any more says so", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: null });
  await render(<ListingScreen />);

  expect(await screen.findByText("This piece isn't available any more.")).toBeOnTheScreen();
});

test("I can add a piece to my bag, and then open the bag from the same button", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Add to bag" }));

  expect(addToBag).toHaveBeenCalledWith("blouse-id");
  await fireEvent.press(await screen.findByRole("button", { name: "Added to bag · view bag" }));
  expect(router.push).toHaveBeenCalledWith("/bag");
});

test("a piece already in my bag says so", async () => {
  jest.mocked(isInBag).mockResolvedValue({ ok: true, value: true });
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("button", { name: "Added to bag · view bag" })).toBeOnTheScreen();
});

test("a piece that just sold can't be added, and I'm told why", async () => {
  jest.mocked(addToBag).mockResolvedValue({ ok: false, message: "This piece can't be added to your bag. It may have just sold." });
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Add to bag" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("This piece can't be added to your bag. It may have just sold.");
});

test("sold pieces and my own pieces have no Add to bag", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: { ...blouse, status: "sold" } });
  await render(<ListingScreen />);
  expect(await screen.findByText("Sold")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Add to bag" })).toBeNull();

  mockUserId = "seller-id";
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);
  expect(await screen.findByRole("header", { name: "Frill collar pink blouse" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Add to bag" })).toBeNull();
});

test("a buyer can make an offer from the listing page", async () => {
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("link", { name: "Make an offer" }));

  expect(router.push).toHaveBeenCalledWith("/make-offer/blouse-id");
});

test("a buyer can message the seller about the piece", async () => {
  jest.mocked(startConversation).mockResolvedValue({ ok: true, value: "conversation-id" });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("link", { name: "Message Maya" }));

  expect(startConversation).toHaveBeenCalledWith({ listingId: "blouse-id" });
  expect(router.push).toHaveBeenCalledWith("/conversation/conversation-id");
});

test("a business seller's piece says Business and explains the 14 day returns", async () => {
  jest.mocked(getListing).mockResolvedValue({
    ok: true,
    value: { ...blouse, seller: { username: "maya", display_name: "Maya Okafor", avatar_path: null, is_verified_brand: false, seller_kind: "business" } },
  });
  await render(<ListingScreen />);

  expect(await screen.findByText("Business")).toBeOnTheScreen();
  expect(screen.getByText(/return it within 14 days of delivery for any reason/)).toBeOnTheScreen();
});

test("a piece the law excludes says it can't be returned for a change of mind", async () => {
  jest.mocked(getListing).mockResolvedValue({
    ok: true,
    value: {
      ...blouse,
      no_change_of_mind_return: true,
      seller: { username: "maya", display_name: "Maya Okafor", avatar_path: null, is_verified_brand: false, seller_kind: "business" },
    },
  });
  await render(<ListingScreen />);

  expect(await screen.findByText(/can't be returned for a change of mind, by law/)).toBeOnTheScreen();
});

test("an individual seller's piece has no change of mind returns", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("header", { name: "Frill collar pink blouse" })).toBeOnTheScreen();
  expect(screen.queryByText("Returns")).toBeNull();
  expect(screen.queryByText("Business")).toBeNull();
});

test("opening a listing counts a view for its seller", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("header", { name: "Frill collar pink blouse" })).toBeOnTheScreen();
  expect(recordListingView).toHaveBeenCalledWith(blouse.id);
});

test("a verified brand's sample shows the Brand badge and the Sample tag", async () => {
  jest.mocked(getListing).mockResolvedValue({
    ok: true,
    value: {
      ...blouse,
      brand_tag: "sample",
      seller: { username: "maya", display_name: "Maya Okafor", avatar_path: null, is_verified_brand: true, seller_kind: "business" },
    },
  });
  await render(<ListingScreen />);

  expect(within(await screen.findByLabelText("Sold by Maya Okafor")).getByText("Brand")).toBeOnTheScreen();
  expect(screen.getByText("Sample")).toBeOnTheScreen();
});

test("buyers can ask whether a piece fits their wardrobe", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("button", { name: "Does this fit my wardrobe?" })).toBeOnTheScreen();
});

test("sellers aren't asked whether their own piece fits their wardrobe", async () => {
  mockUserId = "seller-id";
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  expect(await screen.findByRole("header", { name: blouse.title })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Does this fit my wardrobe?" })).toBeNull();
});

test("from a listing for sale I can create an outfit", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("link", { name: "Create an outfit" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/create-outfit", params: { listing: "blouse-id" } });
});

test("a piece's page has a Back button at the top that goes back", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: blouse });
  await render(<ListingScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Back" }));

  expect(router.back).toHaveBeenCalled();
});
