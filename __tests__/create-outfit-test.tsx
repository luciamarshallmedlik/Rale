import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import CreateOutfit from "@/app/create-outfit";
import { addToBag } from "@/lib/bag";
import { getListing, type ListingDetail, type ListingSummary } from "@/lib/listings";
import { saveOutfit } from "@/lib/outfits";
import { getSavedListings } from "@/lib/saved";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

let mockParams: { listing?: string; piece?: string } = { listing: "shirt-id" };
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "me" } } }) }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), getListing: jest.fn(), photoUrl: (path: string) => `https://photos.test/${path}` }));
jest.mock("@/lib/saved", () => ({ getSavedListings: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({ getWardrobePieces: jest.fn() }));
jest.mock("@/lib/outfits", () => ({ ...jest.requireActual("@/lib/outfits"), saveOutfit: jest.fn() }));
jest.mock("@/lib/bag", () => ({ addToBag: jest.fn() }));

const shirt: ListingDetail = {
  id: "shirt-id",
  seller_id: "seller-id",
  status: "live",
  title: "Striped linen shirt",
  brand_id: 2,
  category: "Shirts and blouses",
  size: "12",
  colours: ["Blue"],
  fabric: "Linen",
  condition: "Very good",
  description: "",
  price_pence: 1800,
  delivery_speeds: ["standard"],
  front_photo_path: "seller-id/front.jpg",
  back_photo_path: "seller-id/back.jpg",
  created_at: "2026-12-01T10:00:00Z",
  published_at: "2026-12-01T10:00:00Z",
  brand: { name: "COS" },
  no_change_of_mind_return: false,
  seller: { username: "b", display_name: "B", avatar_path: null, is_verified_brand: false, seller_kind: "individual" },
  removed_at: null,
  brand_tag: null,
};
const piece = (id: string, category: string, extra: Partial<WardrobePiece> = {}): WardrobePiece => ({
  id,
  status: "saved",
  aiStatus: "drafted",
  category,
  colours: [],
  fabric: "",
  pattern: null,
  brandId: null,
  brandName: null,
  isFavourite: false,
  isPublic: false,
  archived: false,
  frontPhotoUrl: null,
  photoPaths: [`${id}/f.jpg`, `${id}/b.jpg`],
  ...extra,
});
const saved = (id: string, title: string, price: number): ListingSummary => ({
  id,
  title,
  price_pence: price,
  size: "12",
  delivery_speeds: ["standard"],
  front_photo_path: `${id}.jpg`,
  status: "live",
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { listing: "shirt-id" };
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: shirt });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [piece("jeans", "Jeans"), piece("coat", "Coats and jackets", { archived: true }), piece("draft", "Tops", { status: "draft" })],
  });
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [saved("bag-id", "Leather bag", 4200), { ...saved("gone", "Sold skirt", 900), status: "sold" }] });
  jest.mocked(saveOutfit).mockResolvedValue({ ok: true, value: null });
  jest.mocked(addToBag).mockResolvedValue({ ok: true, value: null });
});

test("I put a listing with my own pieces and saved listings, then save the outfit", async () => {
  await render(<CreateOutfit />);

  expect(await screen.findByText("This piece")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Save outfit" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Add Coats and jackets" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add Tops" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Add Jeans" }));
  await fireEvent.press(screen.getByRole("button", { name: "Shop" }));
  expect(screen.queryByRole("button", { name: "Add Sold skirt" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Add Leather bag" }));

  await fireEvent.press(screen.getByRole("button", { name: "Save outfit" }));
  expect(saveOutfit).toHaveBeenCalledWith(["jeans"], ["shirt-id", "bag-id"], null);
  await fireEvent.press(await screen.findByRole("button", { name: "Saved to Outfits" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe?tab=Outfits");
});

test("I can put every piece for sale in my bag at once", async () => {
  await render(<CreateOutfit />);
  await fireEvent.press(await screen.findByRole("button", { name: "Shop" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add Leather bag" }));

  await fireEvent.press(screen.getByRole("button", { name: "Add 2 to bag · £60" }));
  expect(addToBag).toHaveBeenCalledWith("shirt-id");
  expect(addToBag).toHaveBeenCalledWith("bag-id");
  expect(await screen.findByRole("button", { name: "Added to bag · view bag" })).toBeOnTheScreen();
});

test("tapping a piece for sale in the outfit picks just that one to buy, and tapping it again goes back to all", async () => {
  await render(<CreateOutfit />);
  await fireEvent.press(await screen.findByRole("button", { name: "Add Jeans" }));
  await fireEvent.press(screen.getByRole("button", { name: "Shop" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add Leather bag" }));
  expect(screen.queryByRole("button", { name: "Pick Jeans" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Pick Leather bag" }));
  expect(screen.getByRole("button", { name: "Pick Leather bag", selected: true })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Add 2 to bag · £60" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Pick Leather bag" }));
  expect(screen.getByRole("button", { name: "Add 2 to bag · £60" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Pick Leather bag" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add 1 to bag · £42" }));
  expect(addToBag).toHaveBeenCalledTimes(1);
  expect(addToBag).toHaveBeenCalledWith("bag-id");
});

test("starting from my wardrobe, there's nothing to buy until I add a listing", async () => {
  mockParams = { piece: "jeans" };
  await render(<CreateOutfit />);

  expect(await screen.findByText("This piece")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /to bag/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add Jeans" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Shop" }));
  await fireEvent.press(screen.getByRole("button", { name: "Add Leather bag" }));
  expect(screen.getByRole("button", { name: "Add 1 to bag · £42" })).toBeOnTheScreen();
});

test("an outfit has up to 4 pieces", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: ["a", "b", "c", "d"].map((id) => piece(id, `Piece ${id}`)) });
  await render(<CreateOutfit />);
  for (const id of ["a", "b", "c"]) {
    await fireEvent.press(await screen.findByRole("button", { name: `Add Piece ${id}` }));
  }
  await fireEvent.press(screen.getByRole("button", { name: "Add Piece d" }));

  expect(screen.getByText("An outfit has up to 4 pieces. Take one out to add another.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Add Piece d" })).not.toBeSelected();
  await fireEvent.press(screen.getAllByRole("button", { name: "Take out Piece a" })[0]);
  expect(screen.queryByText("An outfit has up to 4 pieces. Take one out to add another.")).toBeNull();
});

test("a sold listing can't start an outfit", async () => {
  jest.mocked(getListing).mockResolvedValue({ ok: true, value: { ...shirt, status: "sold" } });
  await render(<CreateOutfit />);

  expect(await screen.findByText("This piece can't go in an outfit. It may have sold or been removed.")).toBeOnTheScreen();
});

test("if saving fails I see why", async () => {
  jest.mocked(saveOutfit).mockResolvedValue({ ok: false, message: "One of these pieces can't go in an outfit any more. It may have just sold." });
  await render(<CreateOutfit />);
  await fireEvent.press(await screen.findByRole("button", { name: "Add Jeans" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save outfit" }));

  expect(await screen.findByText("One of these pieces can't go in an outfit any more. It may have just sold.")).toBeOnTheScreen();
});
