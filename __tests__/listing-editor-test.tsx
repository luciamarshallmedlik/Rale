import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import EditListing from "@/app/edit-listing/[id]";
import { confirmDraft, type Draft, getDraftOptions, getListingToEdit, saveListing, setListingAvailable } from "@/lib/drafts";
import { getLowestOffer, setLowestOffer } from "@/lib/offers";
import { getSellerSettings, setBrandTag, setChangeOfMindExempt, NEW_SELLER_SETTINGS, setCollectionAddress } from "@/lib/seller";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/drafts", () => ({
  ...jest.requireActual("@/lib/drafts"),
  getListingToEdit: jest.fn(),
  getDraftOptions: jest.fn(),
  saveListing: jest.fn(),
  confirmDraft: jest.fn(),
  deleteListing: jest.fn(),
  setListingAvailable: jest.fn(),
}));
jest.mock("@/lib/seller", () => ({
  ...jest.requireActual("@/lib/seller"),
  getSellerSettings: jest.fn(),
  setCollectionAddress: jest.fn(),
  setChangeOfMindExempt: jest.fn(),
  setBrandTag: jest.fn(),
}));
jest.mock("@/lib/offers", () => ({ ...jest.requireActual("@/lib/offers"), getLowestOffer: jest.fn(), setLowestOffer: jest.fn() }));
const mockProfile = { seller_kind: "individual", is_verified_brand: false };
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } }, profile: mockProfile }) }));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: "draft-id" }) }));

const draft: Draft = {
  id: "draft-id",
  status: "draft",
  ai_status: "drafted",
  title: "Green silk wrap dress",
  brand_id: null,
  category: "Dresses",
  size: "10",
  colours: [],
  fabric: "",
  condition: "Excellent",
  description: "",
  price_pence: null,
  delivery_speeds: [],
  front_photo_path: "u1/a_front.jpg",
  back_photo_path: "u1/a_back.jpg",
  no_change_of_mind_return: false,
  brand_tag: null,
  brand: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.seller_kind = "individual";
  mockProfile.is_verified_brand = false;
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: draft });
  jest.mocked(getSellerSettings).mockResolvedValue({ ok: true, value: NEW_SELLER_SETTINGS });
  jest.mocked(getDraftOptions).mockResolvedValue({
    ok: true,
    value: {
      categories: ["Dresses", "Tops"],
      sizes: ["10", "12"],
      colours: ["Green", "Black"],
      conditions: ["Excellent", "Good"],
      brands: [
        { id: 5, name: "Ganni", is_banned: false },
        { id: 9, name: "Check brand", is_banned: true },
      ],
    },
  });
  jest.mocked(saveListing).mockResolvedValue({ ok: true, value: null });
  jest.mocked(confirmDraft).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getLowestOffer).mockResolvedValue({ ok: true, value: null });
  jest.mocked(setLowestOffer).mockResolvedValue({ ok: true, value: null });
});

test("empty fields are marked Add this, and the draft can't be confirmed until they're filled in", async () => {
  await render(<EditListing />);

  expect(await screen.findByText("Add brand, price, delivery to list this piece.")).toBeOnTheScreen();
  expect(screen.getAllByText("Add this").length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Confirm and list" })).toBeDisabled();
});

test("a banned brand can't be chosen, and I see why", async () => {
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Check brand" }));

  expect(screen.getByText("RALE doesn't allow listings from Check brand. Choose another brand.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Check brand" })).not.toBeSelected();
});

test("once everything is filled in, I can confirm and the piece is listed", async () => {
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Ganni" }));
  await fireEvent.changeText(screen.getByLabelText("Price, £"), "45.50");
  await fireEvent.press(screen.getByRole("button", { name: "Standard" }));
  await fireEvent.press(screen.getByRole("button", { name: "Confirm and list" }));

  expect(saveListing).toHaveBeenCalledWith(
    "draft-id",
    expect.objectContaining({ brand_id: 5, price_pence: 4550, delivery_speeds: ["standard"] }),
  );
  expect(confirmDraft).toHaveBeenCalledWith("draft-id");
  expect(router.back).toHaveBeenCalled();
});

test("a price that isn't pounds and pence from £1 to £10,000 is explained", async () => {
  await render(<EditListing />);

  await fireEvent.changeText(await screen.findByLabelText("Price, £"), "0.50");

  expect(screen.getByText("Enter a price in pounds and pence, from £1 to £10,000.")).toBeOnTheScreen();
});

const VERIFIED_SELLER = { ...NEW_SELLER_SETTINGS, can_offer_same_day: true };

test("a seller who isn't verified is told same day is only for verified sellers", async () => {
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Same day" }));

  expect(screen.getByRole("button", { name: "Same day" })).not.toBeSelected();
  expect(screen.getByText("Same day is only for verified sellers. You can offer next day and standard.")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Address")).toBeNull();
});

test("for a verified seller, same day first asks for my collection address, and a London address turns it on", async () => {
  jest.mocked(getSellerSettings).mockResolvedValue({ ok: true, value: VERIFIED_SELLER });
  jest.mocked(setCollectionAddress).mockResolvedValue({ ok: true, value: true });
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Same day" }));
  expect(screen.getByRole("button", { name: "Same day" })).not.toBeSelected();
  await fireEvent.changeText(screen.getByLabelText("Address"), "12 Mare Street");
  await fireEvent.changeText(screen.getByLabelText("Town or city"), "London");
  await fireEvent.changeText(screen.getByLabelText("Postcode"), "e83pn");
  await fireEvent.press(screen.getByRole("button", { name: "Save address" }));

  expect(setCollectionAddress).toHaveBeenCalledWith({ address: "12 Mare Street", town: "London", postcode: "e83pn" });
  expect(screen.getByRole("button", { name: "Same day" })).toBeSelected();
  expect(screen.getByText("Couriers collect from E8 3PN.")).toBeOnTheScreen();
});

test("for a verified seller, an address outside London doesn't turn on same day, and I see why", async () => {
  jest.mocked(getSellerSettings).mockResolvedValue({ ok: true, value: VERIFIED_SELLER });
  jest.mocked(setCollectionAddress).mockResolvedValue({ ok: true, value: false });
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Same day" }));
  await fireEvent.changeText(screen.getByLabelText("Address"), "1 High Street");
  await fireEvent.changeText(screen.getByLabelText("Town or city"), "Bristol");
  await fireEvent.changeText(screen.getByLabelText("Postcode"), "BS1 4DJ");
  await fireEvent.press(screen.getByRole("button", { name: "Save address" }));

  expect(screen.getByRole("button", { name: "Same day" })).not.toBeSelected();
  expect(screen.getByText(/That address isn't in London, so same day isn't available/)).toBeOnTheScreen();
});

test("for a verified seller with a London address already saved, same day can be chosen straight away", async () => {
  jest.mocked(getSellerSettings).mockResolvedValue({
    ok: true,
    value: { ...VERIFIED_SELLER, collection_address: "12 Mare Street", collection_town: "London", collection_postcode: "E8 3PN", collection_in_london: true },
  });
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Same day" }));

  expect(screen.getByRole("button", { name: "Same day" })).toBeSelected();
  expect(setCollectionAddress).not.toHaveBeenCalled();
});

const liveListing: Draft = {
  ...draft,
  status: "live",
  brand_id: 5,
  brand: { name: "Ganni", is_banned: false },
  price_pence: 4500,
  delivery_speeds: ["standard"],
};

test("I can edit a live listing and save the changes", async () => {
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: liveListing });
  await render(<EditListing />);

  expect(await screen.findByText("Edit listing")).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Price, £"), "40");
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  expect(saveListing).toHaveBeenCalledWith("draft-id", expect.objectContaining({ price_pence: 4000 }));
  expect(confirmDraft).not.toHaveBeenCalled();
  expect(router.back).toHaveBeenCalled();
});

test("I can mark a live listing as unavailable, and put it back on sale", async () => {
  jest.mocked(setListingAvailable).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: liveListing });
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Mark as unavailable" }));
  expect(setListingAvailable).toHaveBeenCalledWith("draft-id", false);

  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: { ...liveListing, status: "unavailable" } });
  await render(<EditListing />);
  expect(await screen.findByText("Buyers can't see this piece while it's unavailable.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Put back on sale" }));
  expect(setListingAvailable).toHaveBeenCalledWith("draft-id", true);
});

test("a sold or deleted piece can't be opened for editing", async () => {
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: null });
  await render(<EditListing />);

  expect(await screen.findByText("We couldn't find that piece. It may have sold or been deleted.")).toBeOnTheScreen();
});

test("I can set the lowest offer I'll accept, and it's saved with the listing", async () => {
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Ganni" }));
  await fireEvent.changeText(screen.getByLabelText("Price, £"), "45");
  await fireEvent.changeText(screen.getByLabelText("Lowest offer you'll accept, £ (optional)"), "35");
  await fireEvent.press(screen.getByRole("button", { name: "Standard" }));
  await fireEvent.press(screen.getByRole("button", { name: "Confirm and list" }));

  expect(setLowestOffer).toHaveBeenCalledWith("draft-id", 3500);
  expect(confirmDraft).toHaveBeenCalledWith("draft-id");
});

test("a business seller can mark a piece the law excludes from change of mind returns", async () => {
  mockProfile.seller_kind = "business";
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: liveListing });
  jest.mocked(saveListing).mockResolvedValue({ ok: true, value: null });
  jest.mocked(setChangeOfMindExempt).mockResolvedValue({ ok: true, value: null });
  await render(<EditListing />);

  await fireEvent(await screen.findByLabelText("Can't be returned for a change of mind"), "valueChange", true);
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  expect(setChangeOfMindExempt).toHaveBeenCalledWith("draft-id", true);
});

test("individual sellers don't see the change of mind setting", async () => {
  await render(<EditListing />);

  expect(await screen.findByLabelText("Price, £")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Can't be returned for a change of mind")).toBeNull();
});

test("a verified brand tags a listing as a sample", async () => {
  mockProfile.seller_kind = "business";
  mockProfile.is_verified_brand = true;
  jest.mocked(getListingToEdit).mockResolvedValue({ ok: true, value: liveListing });
  jest.mocked(saveListing).mockResolvedValue({ ok: true, value: null });
  jest.mocked(setBrandTag).mockResolvedValue({ ok: true, value: null });
  await render(<EditListing />);

  await fireEvent.press(await screen.findByRole("button", { name: "Sample" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  expect(setBrandTag).toHaveBeenCalledWith("draft-id", "sample");
});

test("sellers who aren't verified brands can't tag listings", async () => {
  await render(<EditListing />);

  expect(await screen.findByLabelText("Price, £")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Unworn return" })).toBeNull();
});
