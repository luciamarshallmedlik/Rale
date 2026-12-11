import { fireEvent, render, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";

import NewPostScreen from "@/app/(app)/new-post";
import PostScreen from "@/app/(app)/post/[id]";
import { getPost, type PostDetail, publishPost, uploadPostPhoto } from "@/lib/posts";

const mockParams = { id: "post-id" };
const mockSession = { user: { id: "me" } };

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/posts", () => ({
  ...jest.requireActual("@/lib/posts"),
  uploadPostPhoto: jest.fn(),
  publishPost: jest.fn(),
  getPost: jest.fn(),
  deletePost: jest.fn(),
  postPhotoUrl: (path: string) => `https://photos/${path}`,
}));
jest.mock("@/lib/seller", () => ({ ...jest.requireActual("@/lib/seller"), getMyListings: jest.fn().mockResolvedValue({ ok: true, value: [] }) }));
jest.mock("@/lib/saved", () => ({ getSavedListings: jest.fn().mockResolvedValue({ ok: true, value: [] }) }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: mockSession }) }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(uploadPostPhoto).mockImplementation(async (_userId, uri) => ({ ok: true, value: `me/${uri}.jpg` }));
});

test("I post two photos with a caption and tags, and see my post", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [
      { uri: "one", width: 1, height: 1 },
      { uri: "two", width: 1, height: 1 },
    ],
  });
  jest.mocked(publishPost).mockResolvedValue({ ok: true, value: { outcome: "published", postId: "new-post" } });
  await render(<NewPostScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Post" }));
  expect(screen.getByText("Add at least one photo.")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Add photos" }));
  await fireEvent.changeText(screen.getByLabelText("Caption (optional)"), "Sunday best");
  await fireEvent.changeText(screen.getByLabelText("Style tags, separated by commas (optional)"), "Vintage, Knitwear, vintage ");
  await fireEvent.press(screen.getByRole("button", { name: "Post" }));

  expect(uploadPostPhoto).toHaveBeenCalledTimes(2);
  expect(publishPost).toHaveBeenCalledWith(
    expect.objectContaining({ kind: "images", caption: "Sunday best", photoPaths: ["me/one.jpg", "me/two.jpg"], styleTags: ["Vintage", "Knitwear", "vintage"] }),
  );
  expect(router.replace).toHaveBeenCalledWith("/post/new-post");
});

test("a post held by the automated check tells me it's being looked at", async () => {
  jest.mocked(publishPost).mockResolvedValue({ ok: true, value: { outcome: "held", postId: "held-post" } });
  await render(<NewPostScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Article" }));
  await fireEvent.changeText(screen.getByLabelText("Title"), "Why I only knit with mohair");
  await fireEvent.changeText(screen.getByLabelText("Text"), "It forgives every dropped stitch.");
  await fireEvent.press(screen.getByRole("button", { name: "Post" }));

  expect(publishPost).toHaveBeenCalledWith(expect.objectContaining({ kind: "article", title: "Why I only knit with mohair" }));
  expect(await screen.findByText(/needs a quick look from the RALE team/)).toBeOnTheScreen();
});

test("a guide needs a heading for every section", async () => {
  await render(<NewPostScreen />);

  await fireEvent.press(screen.getByRole("button", { name: "Guide" }));
  await fireEvent.changeText(screen.getByLabelText("Title"), "Knitwear gifting guide");
  await fireEvent.press(screen.getByRole("button", { name: "Post" }));

  expect(screen.getByText("A guide needs a title, and every section needs a heading.")).toBeOnTheScreen();
  expect(publishPost).not.toHaveBeenCalled();
});

const guide: PostDetail = {
  id: "post-id",
  author_id: "hattie-id",
  kind: "guide",
  status: "published",
  caption: "",
  title: "Knitwear gifting guide",
  body: "Secondhand knits make the best presents.",
  style_tags: ["Knitwear"],
  published_at: "2026-12-12T10:00:00Z",
  created_at: "2026-12-12T10:00:00Z",
  author: { username: "hattie", display_name: "Hattie Blake", avatar_path: null },
  post_media: [],
  guide_sections: [{ position: 0, heading: "Under £20", body: "Small, squishy and kind." }],
  post_listings: [
    { section: 0, position: 0, listing: { id: "l1", title: "Cobalt beanie", price_pence: 1600, front_photo_path: null, status: "live" } },
    { section: 0, position: 1, listing: { id: "l2", title: "Stripe beanie", price_pence: 1600, front_photo_path: null, status: "sold" } },
    { section: 0, position: 2, listing: null },
  ],
};

test("a guide shows its sections, and pieces that sold or went show as Sold", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  await render(<PostScreen />);

  expect(await screen.findByRole("header", { name: "Knitwear gifting guide" })).toBeOnTheScreen();
  expect(screen.getByText("Under £20")).toBeOnTheScreen();
  expect(screen.getByText("£16")).toBeOnTheScreen();
  expect(screen.getAllByText("Sold")).toHaveLength(2);
  expect(screen.getByText("Report this post")).toBeOnTheScreen();
});

test("my own held post says it's being looked at, and I can delete it", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: { ...guide, author_id: "me", status: "held" } });
  await render(<PostScreen />);

  expect(await screen.findByText(/taking a quick look/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Delete post" })).toBeOnTheScreen();
  expect(screen.queryByText("Report this post")).toBeNull();
});
