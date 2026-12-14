import { fireEvent, render, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";

import CampaignsScreen from "@/app/admin/campaigns";
import { CampaignBanner } from "@/components/campaign-banner";
import { type Campaign, getAllCampaigns, getRunningCampaign, postIdsIn, saveCampaign, uploadCampaignImage } from "@/lib/campaigns";
import { searchShop, type ShopListing } from "@/lib/listings";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/campaigns", () => ({
  ...jest.requireActual("@/lib/campaigns"),
  getRunningCampaign: jest.fn(),
  getAllCampaigns: jest.fn(),
  saveCampaign: jest.fn(),
  deleteCampaign: jest.fn(),
  uploadCampaignImage: jest.fn(),
  campaignImageUrl: (path: string) => `https://campaigns.test/${path}`,
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  searchShop: jest.fn(),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "admin-id" } } }) }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const shirt: ShopListing = { id: "l1", title: "Linen shirt", price_pence: 2400, size: "M", delivery_speeds: ["standard"], front_photo_path: "s/shirt.jpg", status: "live", category: "Tops", colours: [], fabric: "Linen", brand_id: null };
const spring: Campaign = {
  id: "c1",
  title: "Spring formals",
  image_path: "admin-id/spring.jpg",
  starts_at: "2027-02-28T00:00:00Z",
  ends_at: "2027-03-31T23:00:00Z",
  items: [{ type: "listing", listing: shirt }],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAllCampaigns).mockResolvedValue({ ok: true, value: [] });
});

test("the running campaign is pinned with a link to shop it", async () => {
  jest.mocked(getRunningCampaign).mockResolvedValue({ ok: true, value: spring });
  await render(<CampaignBanner />);

  expect(await screen.findByRole("header", { name: "Spring formals" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "Shop the campaign" }));
  expect(router.push).toHaveBeenCalledWith("/campaign/c1");
});

test("with no campaign running, nothing is pinned", async () => {
  jest.mocked(getRunningCampaign).mockResolvedValue({ ok: true, value: null });
  await render(<CampaignBanner />);

  expect(screen.queryByText("Shop the campaign")).toBeNull();
});

test("an Admin creates a campaign with an image, dates, a piece and a post", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "picked", width: 1, height: 1 }] });
  jest.mocked(uploadCampaignImage).mockResolvedValue({ ok: true, value: "admin-id/new.jpg" });
  jest.mocked(searchShop).mockResolvedValue({ ok: true, value: [shirt] });
  jest.mocked(saveCampaign).mockResolvedValue({ ok: true, value: "c2" });
  await render(<CampaignsScreen />);

  await fireEvent.changeText(screen.getByLabelText("Title"), "Summer linen");
  await fireEvent.changeText(screen.getByLabelText("Start date, like 2027-03-01"), "2027-06-01");
  await fireEvent.changeText(screen.getByLabelText("Last day, like 2027-03-31"), "2027-06-30");
  await fireEvent.press(screen.getByRole("button", { name: "Add image" }));
  await fireEvent.changeText(screen.getByLabelText("Find pieces to link"), "linen");
  await fireEvent.press(await screen.findByRole("checkbox", { name: /Linen shirt/ }));
  await fireEvent.changeText(
    screen.getByLabelText("Links to posts, one per line"),
    "https://rale.test/post/0b7e9a52-3c1d-4f6e-9a8b-1c2d3e4f5a6b",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Create campaign" }));
  expect(screen.getByText("Write a reason. It goes in the audit log.")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Reason, for the audit log"), "Summer push");
  await fireEvent.press(screen.getByRole("button", { name: "Create campaign" }));

  expect(saveCampaign).toHaveBeenCalledWith(
    null,
    {
      title: "Summer linen",
      imagePath: "admin-id/new.jpg",
      startsAt: "2027-05-31T23:00:00.000Z",
      endsAt: "2027-06-30T23:00:00.000Z",
      listingIds: ["l1"],
      postIds: ["0b7e9a52-3c1d-4f6e-9a8b-1c2d3e4f5a6b"],
    },
    "Summer push",
  );
});

test("editing keeps London dates across the clock change", async () => {
  jest.mocked(saveCampaign).mockResolvedValue({ ok: true, value: "c1" });
  jest.mocked(getAllCampaigns).mockResolvedValue({ ok: true, value: [spring] });
  await render(<CampaignsScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Edit Spring formals" }));
  expect(screen.getByLabelText("Start date, like 2027-03-01")).toHaveDisplayValue("2027-02-28");
  expect(screen.getByLabelText("Last day, like 2027-03-31")).toHaveDisplayValue("2027-03-31");
  await fireEvent.changeText(screen.getByLabelText("Reason, for the audit log"), "Fix title");
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  expect(saveCampaign).toHaveBeenCalledWith(
    "c1",
    expect.objectContaining({ startsAt: "2027-02-28T00:00:00.000Z", endsAt: "2027-03-31T23:00:00.000Z", listingIds: ["l1"] }),
    "Fix title",
  );
});

test("post links are read for their ids, once each", () => {
  const id = "0b7e9a52-3c1d-4f6e-9a8b-1c2d3e4f5a6b";
  expect(postIdsIn(`https://rale.test/post/${id}\n${id}\nnonsense`)).toEqual([id]);
});
