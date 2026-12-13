import { fireEvent, render, screen } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";

import NewPostScreen from "@/app/(app)/new-post";
import PostScreen from "@/app/(app)/post/[id]";
import { addComment, deleteComment, getComments, getPostCounts, type PostComment, setLiked } from "@/lib/comments";
import { recordQuickSkip } from "@/lib/feed";
import { getPost, type PostDetail, publishPost, uploadPostPhoto } from "@/lib/posts";
import { isInReferences, removeFromReferences, saveToReferences } from "@/lib/references";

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
jest.mock("@/lib/comments", () => ({
  ...jest.requireActual("@/lib/comments"),
  getPostCounts: jest.fn(),
  getComments: jest.fn(),
  setLiked: jest.fn(),
  addComment: jest.fn(),
  deleteComment: jest.fn(),
}));
jest.mock("@/lib/references", () => ({
  ...jest.requireActual("@/lib/references"),
  isInReferences: jest.fn(),
  saveToReferences: jest.fn(),
  removeFromReferences: jest.fn(),
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  getShopOptions: jest.fn().mockResolvedValue({ ok: true, value: { sizes: [], colours: ["Black", "Cream", "Blue"], conditions: [], brands: [] } }),
}));
jest.mock("@/lib/feed", () => ({ recordQuickSkip: jest.fn() }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: mockSession }) }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getPostCounts).mockResolvedValue({ ok: true, value: new Map([["post-id", { likes: 2, comments: 0, likedByMe: false }]]) });
  jest.mocked(getComments).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(isInReferences).mockResolvedValue({ ok: true, value: false });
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

const comment = (id: string, authorId: string, name: string, body: string, parentId: string | null = null): PostComment => ({
  id,
  author_id: authorId,
  parent_id: parentId,
  body,
  created_at: "2026-12-12T11:00:00Z",
  author: { username: name.toLowerCase(), display_name: name, avatar_path: null },
});

test("I like a post, and if saving fails the like is taken back", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  jest.mocked(setLiked).mockResolvedValueOnce({ ok: true, value: null }).mockResolvedValueOnce({ ok: false, message: "That didn't work. Try again." });
  await render(<PostScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "I like this" }));
  expect(setLiked).toHaveBeenCalledWith("me", "post-id", true);
  expect(screen.getByText("I like this · 3")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Unlike this post" }));
  expect(await screen.findByText("That didn't work. Try again.")).toBeOnTheScreen();
  expect(screen.getByText("I like this · 3")).toBeOnTheScreen();
});

test("comments show with their replies, and I can reply and delete my own", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  jest.mocked(getComments).mockResolvedValue({
    ok: true,
    value: [comment("c1", "zoe-id", "Zoe", "Where is the beanie from?"), comment("c2", "me", "Me", "Same question", "c1")],
  });
  jest.mocked(addComment).mockResolvedValue({ ok: true, value: null });
  jest.mocked(deleteComment).mockResolvedValue({ ok: true, value: null });
  await render(<PostScreen />);

  expect(await screen.findByText("2 comments")).toBeOnTheScreen();
  expect(screen.getByText("Where is the beanie from?")).toBeOnTheScreen();
  expect(screen.getAllByRole("button", { name: "Delete comment" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Report comment" })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Reply to Me" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Reply to Zoe" }));
  await fireEvent.changeText(screen.getByLabelText("Your reply"), "Hattie's shop!");
  await fireEvent.press(screen.getByRole("button", { name: "Reply" }));
  expect(addComment).toHaveBeenCalledWith("me", "post-id", "Hattie's shop!", "c1");

  await fireEvent.press(screen.getByRole("button", { name: "Delete comment" }));
  expect(deleteComment).toHaveBeenCalledWith("c2");
});

test("on my own post I can delete anyone's comment", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: { ...guide, author_id: "me" } });
  jest.mocked(getComments).mockResolvedValue({ ok: true, value: [comment("c1", "zoe-id", "Zoe", "Spam spam")] });
  await render(<PostScreen />);

  expect(await screen.findByRole("button", { name: "Delete comment" })).toBeOnTheScreen();
});

test("saving a post asks what I like about it, then saves it to References", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  jest.mocked(saveToReferences).mockResolvedValue({ ok: true, value: null });
  await render(<PostScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Save this post" }));
  expect(screen.getByText("What do you like about it?")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("checkbox", { name: "Colour" }));
  await fireEvent.press(screen.getByRole("checkbox", { name: "Material or texture" }));
  await fireEvent.press(screen.getByRole("button", { name: "Next" }));

  await fireEvent.press(await screen.findByRole("button", { name: "Cream" }));
  await fireEvent.press(screen.getByRole("button", { name: "Knit" }));
  await fireEvent.press(screen.getByRole("button", { name: "Soft" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save to References" }));

  expect(saveToReferences).toHaveBeenCalledWith("me", "post-id", {
    likesColour: true,
    colours: ["Cream"],
    likesTexture: true,
    textures: ["Knit", "Soft"],
    likesShape: false,
    shapes: [],
  });
  expect(await screen.findByText("You like cream and knit, soft texture.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  expect(screen.getByRole("button", { name: "Remove from References" })).toBeOnTheScreen();
});

test("Next stays off until I pick something I like", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  await render(<PostScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Save this post" }));
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});

test("a saved post can be taken out of References", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  jest.mocked(isInReferences).mockResolvedValue({ ok: true, value: true });
  jest.mocked(removeFromReferences).mockResolvedValue({ ok: true, value: null });
  await render(<PostScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Remove from References" }));
  expect(removeFromReferences).toHaveBeenCalledWith("me", "post-id");
  expect(screen.getByRole("button", { name: "Save this post" })).toBeOnTheScreen();
});

test("leaving someone's post within 3 seconds counts as a quick skip", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  const view = await render(<PostScreen />);
  await screen.findByRole("header", { name: "Knitwear gifting guide" });

  await view.unmount();
  expect(recordQuickSkip).toHaveBeenCalledWith("me", "post-id");
});

test("reading a post for longer isn't a skip, and my own posts never are", async () => {
  jest.mocked(getPost).mockResolvedValue({ ok: true, value: guide });
  const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
  const view = await render(<PostScreen />);
  await screen.findByRole("header", { name: "Knitwear gifting guide" });
  now.mockReturnValue(1_010_000);
  await view.unmount();
  expect(recordQuickSkip).not.toHaveBeenCalled();
  now.mockRestore();

  jest.mocked(getPost).mockResolvedValue({ ok: true, value: { ...guide, author_id: "me" } });
  const mine = await render(<PostScreen />);
  await screen.findByRole("header", { name: "Knitwear gifting guide" });
  await mine.unmount();
  expect(recordQuickSkip).not.toHaveBeenCalled();
});
