import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Bag from "@/app/(app)/bag";
import { type BagItem, getBag, groupBySeller, removeFromBag, saveForLater } from "@/lib/bag";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
  getPostagePrices: () => Promise.resolve({ ok: true, value: { same_day: 799, next_day: 499, standard: 350 } }),
}));
jest.mock("@/lib/profiles", () => ({ avatarUrl: jest.fn() }));
jest.mock("@/lib/bag", () => ({
  ...jest.requireActual("@/lib/bag"),
  getBag: jest.fn(),
  removeFromBag: jest.fn(),
  saveForLater: jest.fn(),
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "buyer-id" } } }) }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  const { Text } = jest.requireActual("react-native");
  return {
    router: { push: jest.fn() },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
    Link: ({ children }: { children: string }) => <Text>{children}</Text>,
  };
});

function piece(overrides: Partial<BagItem>): BagItem {
  return {
    listing_id: "id",
    added_at: "2026-12-09T10:00:00Z",
    title: "Piece",
    price_pence: 1000,
    size: "10",
    front_photo_path: "seller/front.jpg",
    delivery_speeds: ["next_day", "standard"],
    seller_id: "hattie-id",
    seller_username: "hattie",
    seller_display_name: "Hattie Blake",
    seller_avatar_path: null,
    seller_is_brand: false,
    available: true,
    ...overrides,
  };
}

const beanie = piece({ listing_id: "beanie", title: "Mohair beanie", price_pence: 2400, size: "One size" });
const stripes = piece({ listing_id: "stripes", title: "Stripe beanie", price_pence: 1600, size: "One size" });
const flats = piece({
  listing_id: "flats",
  title: "Red ballet flats",
  price_pence: 2400,
  size: "5",
  seller_id: "rosa-id",
  seller_display_name: "Rosa Bennett",
});
const skirt = piece({
  listing_id: "skirt",
  title: "Cocoon midi skirt",
  seller_id: "cos-id",
  seller_display_name: "COS",
  seller_is_brand: true,
  available: false,
});

beforeEach(() => {
  jest.clearAllMocks();
});

test("pieces are grouped by seller, in the order I added them", () => {
  const groups = groupBySeller([beanie, flats, stripes]);

  expect(groups.map((group) => group.sellerName)).toEqual(["Hattie Blake", "Rosa Bennett"]);
  expect(groups[0].items.map((item) => item.title)).toEqual(["Mohair beanie", "Stripe beanie"]);
});

test("the bag groups pieces by seller and totals the seller I'm checking out", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [beanie, stripes, flats] });
  await render(<Bag />);

  expect(await screen.findByText("Check out one seller at a time. Pieces from the same seller share postage.")).toBeOnTheScreen();
  expect(screen.getByRole("radio", { name: "Check out Hattie Blake" })).toBeChecked();
  expect(screen.getByText("From Hattie Blake")).toBeOnTheScreen();
  expect(screen.getByText("2 pieces")).toBeOnTheScreen();
  expect(screen.getByText("£40")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("radio", { name: "Check out Rosa Bennett" }));

  expect(screen.getByText("From Rosa Bennett")).toBeOnTheScreen();
  expect(screen.getByText("1 piece")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Pay Now" }));
  expect(router.push).toHaveBeenCalledWith("/checkout/rosa-id?speed=standard");
});

test("the sellers I'm not checking out are faded", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [beanie, flats] });
  await render(<Bag />);

  const card = async (name: string) => (await screen.findByRole("radio", { name })).parent;
  expect(await card("Check out Rosa Bennett")).toHaveStyle({ opacity: 0.45 });
  expect(await card("Check out Hattie Blake")).not.toHaveStyle({ opacity: 0.45 });

  await fireEvent.press(screen.getByRole("radio", { name: "Check out Rosa Bennett" }));
  expect(await card("Check out Hattie Blake")).toHaveStyle({ opacity: 0.45 });
});

test("I choose delivery in the bag and see the total, then check out with that speed", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [beanie, stripes] });
  await render(<Bag />);

  expect(await screen.findByRole("radio", { name: "Standard · £3.50" })).toBeChecked();
  expect(screen.getByText("RALE service fee")).toBeOnTheScreen();
  expect(screen.getByText("£2.70")).toBeOnTheScreen();
  expect(screen.getByText("£46.20")).toBeOnTheScreen();
  expect(screen.queryByText(/buyer protection/i)).toBeNull();

  await fireEvent.press(screen.getByRole("radio", { name: "Next day · £4.99" }));
  expect(screen.getByText("£47.69")).toBeOnTheScreen();
  expect(screen.getByText("Hattie accepts next day first, then you pay.")).toBeOnTheScreen();
  expect(screen.queryByRole("radio", { name: /Same day/ })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Pay Now" }));
  expect(router.push).toHaveBeenCalledWith("/checkout/hattie-id?speed=next_day");
});

test("a piece that sold while in my bag is marked and can't be checked out", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [skirt, flats] });
  await render(<Bag />);

  expect(await screen.findByText("No longer available")).toBeOnTheScreen();
  expect(screen.getByRole("radio", { name: "Check out COS" })).toBeDisabled();
  expect(screen.getByRole("radio", { name: "Check out Rosa Bennett" })).toBeChecked();
  expect(screen.queryByText("From COS")).toBeNull();
});

test("I can move a piece to Saved", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [beanie, stripes] });
  jest.mocked(saveForLater).mockResolvedValue({ ok: true, value: null });
  await render(<Bag />);

  await screen.findByRole("button", { name: "Remove Mohair beanie" });
  await fireEvent.press(screen.getAllByRole("button", { name: "Save for later" })[0]);

  expect(saveForLater).toHaveBeenCalledWith("buyer-id", "beanie");
  expect(screen.queryByRole("button", { name: "Remove Mohair beanie" })).toBeNull();
  expect(screen.getByRole("button", { name: "Remove Stripe beanie" })).toBeOnTheScreen();
  expect(screen.getByText(/1 saved for later/)).toBeOnTheScreen();
});

test("I can remove a piece", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [flats] });
  jest.mocked(removeFromBag).mockResolvedValue({ ok: true, value: null });
  await render(<Bag />);

  await fireEvent.press(await screen.findByRole("button", { name: "Remove Red ballet flats" }));

  expect(removeFromBag).toHaveBeenCalledWith("flats");
  expect(await screen.findByText("Your bag is empty")).toBeOnTheScreen();
});

test("an empty bag shows faded example sellers and pieces that can't be tapped", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [] });
  await render(<Bag />);

  expect(await screen.findByText("Your bag is empty")).toBeOnTheScreen();
  expect(screen.getByText("Example")).toBeOnTheScreen();
  expect(screen.getAllByText("Cobalt beanie", { includeHiddenElements: true }).length).toBeGreaterThan(0);
  expect(screen.getByText("Rosa Bennett", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText("Jas Kaur", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText("Pay Now", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
});

test("a failed change is explained and the piece stays", async () => {
  jest.mocked(getBag).mockResolvedValue({ ok: true, value: [flats] });
  jest.mocked(removeFromBag).mockResolvedValue({ ok: false, message: "We couldn't update your bag. Try again." });
  await render(<Bag />);

  await fireEvent.press(await screen.findByRole("button", { name: "Remove Red ballet flats" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't update your bag. Try again.");
  expect(screen.getByRole("button", { name: "Remove Red ballet flats" })).toBeOnTheScreen();
});
