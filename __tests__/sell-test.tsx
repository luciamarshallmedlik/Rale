import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Linking, Platform } from "react-native";

import Sell from "@/app/(app)/sell";
import { requestCapturePermissions } from "@/lib/capture-permissions";
import type { ListingSummary } from "@/lib/listings";
import { getPayouts } from "@/lib/payouts";
import { getInDemandNow, getMyListings, getMyListingViews, getMySales } from "@/lib/seller";
import { getWardrobePieces, getWardrobeValue } from "@/lib/wardrobe";

jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/use-capture-uploads", () => ({ useCaptureUploads: () => ({ waiting: 0, error: null }) }));
const mockProfile: { seller_kind: string | null } = { seller_kind: "individual" };
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } }, profile: mockProfile }) }));
jest.mock("react-native-qrcode-svg", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return ({ value }: { value: string }) => <Text>QR code for {value}</Text>;
});
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/components/payouts-card", () => ({ PayoutsCard: () => null }));
jest.mock("@/components/tax-card", () => ({ TaxCard: () => null }));
jest.mock("@/lib/wardrobe", () => ({ getWardrobeValue: jest.fn(), getWardrobePieces: jest.fn() }));
jest.mock("@/lib/drafts", () => ({ getDrafts: jest.fn().mockResolvedValue({ ok: true, value: [] }) }));
jest.mock("@/lib/seller", () => ({
  ...jest.requireActual("@/lib/seller"),
  getMyListings: jest.fn(),
  getMyListingViews: jest.fn(),
  getMySales: jest.fn(),
  getInDemandNow: jest.fn(),
}));
jest.mock("@/lib/payouts", () => ({ ...jest.requireActual("@/lib/payouts"), getPayouts: jest.fn() }));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.seller_kind = "individual";
  jest.mocked(getMyListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getMyListingViews).mockResolvedValue({ ok: true, value: new Map() });
  jest.mocked(getMySales).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getPayouts).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getWardrobeValue).mockResolvedValue({ ok: true, value: { estimatePence: 0, counted: 0, leftOut: 0 } });
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getInDemandNow).mockResolvedValue({ ok: true, value: [] });
});
afterEach(() => {
  Platform.OS = originalOS;
});

test("on a phone, Sell in one upload offers Snaps or one video, asks for permission and opens the camera", async () => {
  Platform.OS = "ios";
  jest.mocked(requestCapturePermissions).mockResolvedValue(true);
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));
  expect(screen.getByRole("header", { name: "List it all at once" })).toBeOnTheScreen();
  expect(requestCapturePermissions).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Start one video" }));

  expect(requestCapturePermissions).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith("/capture");
});

test("on a phone, Snaps opens the camera in Snaps mode", async () => {
  Platform.OS = "android";
  jest.mocked(requestCapturePermissions).mockResolvedValue(true);
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));
  await fireEvent.press(screen.getByRole("button", { name: "Start with Snaps" }));

  expect(router.push).toHaveBeenCalledWith("/capture?mode=snaps");
});

test("if I refuse permission, I see how to turn it on in my phone settings", async () => {
  Platform.OS = "android";
  jest.mocked(requestCapturePermissions).mockResolvedValue(false);
  const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));
  await fireEvent.press(screen.getByRole("button", { name: "Start one video" }));

  expect(await screen.findByText(/You can turn them on in your phone's settings/)).toBeOnTheScreen();
  expect(router.push).not.toHaveBeenCalledWith("/capture");
  await fireEvent.press(screen.getByRole("button", { name: "Open settings" }));
  expect(openSettings).toHaveBeenCalled();
});

test("on the web, Sell in one upload shows a QR code to open the phone app", async () => {
  Platform.OS = "web";
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: "Sell in one upload" }));

  expect(screen.getByText("Open the app on your phone to film your pieces.")).toBeOnTheScreen();
  expect(screen.getByText("QR code for rale://capture")).toBeOnTheScreen();
  expect(screen.getByText("Snaps")).toBeOnTheScreen();
  expect(screen.getByText("One video")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Start with Snaps" })).toBeNull();
  expect(requestCapturePermissions).not.toHaveBeenCalled();
});

const listing = (id: string, title: string, status: ListingSummary["status"]): ListingSummary => ({
  id,
  title,
  status,
  price_pence: 4000,
  size: "10",
  delivery_speeds: ["standard"],
  front_photo_path: `u1/${id}_front.jpg`,
});

test("my listings show whether each piece is for sale, unavailable or sold", async () => {
  jest.mocked(getMyListings).mockResolvedValue({
    ok: true,
    value: [listing("a", "Bow front top", "live"), listing("b", "Velvet blazer", "unavailable"), listing("c", "Satin mini", "sold")],
  });
  await render(<Sell />);

  expect(await screen.findByRole("link", { name: "Bow front top, £40, For sale, 0 views" })).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "Velvet blazer, £40, Unavailable" })).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "Satin mini, £40, Sold" })).toBeOnTheScreen();
});

test("tapping a listing opens it to edit, but a sold one opens its listing page", async () => {
  jest.mocked(getMyListings).mockResolvedValue({
    ok: true,
    value: [listing("a", "Bow front top", "live"), listing("c", "Satin mini", "sold")],
  });
  await render(<Sell />);

  await fireEvent.press(await screen.findByRole("link", { name: /Bow front top/ }));
  expect(router.push).toHaveBeenCalledWith("/edit-listing/a");
  await fireEvent.press(screen.getByRole("link", { name: /Satin mini/ }));
  expect(router.push).toHaveBeenCalledWith("/listing/c");
});

test("before selling for the first time, I'm asked whether I'm an individual or a business", async () => {
  mockProfile.seller_kind = null;
  Platform.OS = "ios";
  await render(<Sell />);

  await fireEvent.press(screen.getByRole("button", { name: /Sell in one upload/ }));

  expect(router.push).toHaveBeenCalledWith("/seller-kind");
  expect(requestCapturePermissions).not.toHaveBeenCalled();
});

test("the Sell tab shows views on my listings and my sales", async () => {
  jest.mocked(getPayouts).mockResolvedValue({
    ok: true,
    value: [
      { id: "p1", amount_pence: 3800, status: "sent", sent_at: "2026-11-14T10:00:00Z", created_at: "2026-11-12T10:00:00Z", order: null },
      { id: "p2", amount_pence: 6000, status: "pending", sent_at: null, created_at: "2026-11-21T10:00:00Z", order: null },
      { id: "p3", amount_pence: 9000, status: "cancelled", sent_at: null, created_at: "2026-11-03T10:00:00Z", order: null },
    ],
  });
  jest.mocked(getMyListings).mockResolvedValue({
    ok: true,
    value: [
      { id: "l1", title: "Bow front top", price_pence: 4000, size: "10", delivery_speeds: ["standard"], front_photo_path: null, status: "live" },
      { id: "l2", title: "Satin mini", price_pence: 4500, size: "8", delivery_speeds: ["standard"], front_photo_path: null, status: "sold" },
    ],
  });
  jest.mocked(getMyListingViews).mockResolvedValue({ ok: true, value: new Map([["l1", 31]]) });
  jest.mocked(getMySales).mockResolvedValue({
    ok: true,
    value: [
      { id: "s1", placed_at: "2026-11-21T10:00:00Z", items_pence: 6000, order_items: [{ title: "Feather trim trousers", listing: null }], shipment: null },
      {
        id: "s2",
        placed_at: "2026-11-12T10:00:00Z",
        items_pence: 3800,
        order_items: [{ title: "Red puff sleeve top", listing: null }],
        shipment: { tracking: "delivered" },
      },
    ],
  });
  await render(<Sell />);

  expect(await screen.findByLabelText("Bow front top, £40, For sale, 31 views")).toBeOnTheScreen();
  expect(screen.getByLabelText("Satin mini, £45, Sold")).toBeOnTheScreen();
  expect(screen.getByText("21 Nov")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "Feather trim trousers, To post, £60" }));
  expect(router.push).toHaveBeenCalledWith("/sale/s1");
  expect(screen.getByRole("link", { name: "Red puff sleeve top, Delivered, £38" })).toBeOnTheScreen();
});

test("the Sell tab estimates my wardrobe value and says how many pieces it left out", async () => {
  jest.mocked(getWardrobeValue).mockResolvedValue({ ok: true, value: { estimatePence: 10500, counted: 3, leftOut: 1 } });
  await render(<Sell />);

  expect(await screen.findByText("About £105")).toBeOnTheScreen();
  expect(screen.getByText("Your wardrobe is worth")).toBeOnTheScreen();
  expect(screen.getByText("From what similar pieces sold for on RALE, for 3 pieces. 1 piece left out, with no similar sales yet.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "See all" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe?tab=Pieces");
});

test("with no similar sales yet, the card says so instead of showing £0", async () => {
  jest.mocked(getWardrobeValue).mockResolvedValue({ ok: true, value: { estimatePence: 0, counted: 0, leftOut: 2 } });
  await render(<Sell />);

  expect(await screen.findByText("Not enough similar pieces have sold on RALE yet to estimate.")).toBeOnTheScreen();
  expect(screen.getByText("2 pieces left out, with no similar sales yet.")).toBeOnTheScreen();
  expect(screen.queryByText(/£0/)).toBeNull();
});

test("with no wardrobe pieces, the wardrobe band shows an example amount and one button to film my wardrobe", async () => {
  await render(<Sell />);

  expect(await screen.findByText("About £1,240")).toBeOnTheScreen();
  expect(screen.getAllByText("Example").length).toBeGreaterThan(0);
  expect(screen.queryByRole("link", { name: "Film your wardrobe" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Film your wardrobe to see what it’s worth" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe?tab=Pieces");
});

test("before I've listed or sold anything, the sections show faded examples, never my own numbers, and the phone app has no List your first piece", async () => {
  Platform.OS = "ios";
  await render(<Sell />);

  expect((await screen.findAllByText("Example")).length).toBeGreaterThan(0);
  expect(screen.getByText("Your sales will appear here.")).toBeOnTheScreen();
  expect(screen.queryByRole("link", { name: /Bow front top/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "List your first piece" })).toBeNull();
});

test("on the web, before I've listed anything, List your first piece opens the ways to list", async () => {
  Platform.OS = "web";
  await render(<Sell />);

  await fireEvent.press(await screen.findByRole("button", { name: "List your first piece" }));
  expect(screen.getByText("List it all at once")).toBeOnTheScreen();
});

test("In demand now shows what's selling across RALE and the range it sells for, and my pieces in those categories", async () => {
  jest.mocked(getInDemandNow).mockResolvedValue({
    ok: true,
    value: [
      { category: "Knitwear", changePercent: 38, lowPence: 1200, highPence: 8500, photoPath: null },
      { category: "Shoes", changePercent: null, lowPence: null, highPence: null, photoPath: null },
    ],
  });
  jest.mocked(getWardrobeValue).mockResolvedValue({ ok: true, value: { estimatePence: 4000, counted: 1, leftOut: 0 } });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [
      {
        id: "w1", status: "saved", aiStatus: "drafted", category: "Knitwear", colours: [], fabric: "Wool", pattern: null, brandId: null,
        brandName: null, isFavourite: false, isPublic: false, archived: false, frontPhotoUrl: null, photoPaths: ["a", "b"],
      },
    ],
  });
  await render(<Sell />);

  expect(await screen.findByLabelText("Knitwear, +38%, sells for £12 to £85")).toBeOnTheScreen();
  expect(screen.getByLabelText("Shoes, New")).toBeOnTheScreen();
  expect(await screen.findByText("High demand")).toBeOnTheScreen();
  expect(screen.getByText("1 piece in your wardrobe")).toBeOnTheScreen();
});

test("if In demand now can't load, it says so and the rest of the tab still works", async () => {
  jest.mocked(getInDemandNow).mockResolvedValue({ ok: false, message: "We couldn't load this. Check your connection and try again." });
  await render(<Sell />);

  expect(await screen.findByText("We couldn't load this. Check your connection and try again.")).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Sell" })).toBeOnTheScreen();
});
