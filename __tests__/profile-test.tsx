import { fireEvent, render, screen } from "@testing-library/react-native";

import ProfileScreen from "@/app/(app)/profile/[username]";
import { getFollowSummary, setFollowing } from "@/lib/follows";
import { isBlockedByMe, setBlocked } from "@/lib/messages";
import { getPostsBy, type PostSummary } from "@/lib/posts";
import { getProfileByUsername, type Profile } from "@/lib/profiles";
import { getPublishedRules } from "@/lib/rules";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

const hattie: Profile = {
  id: "hattie-id",
  username: "hattieblake",
  display_name: "Hattie Blake",
  bio: "Soft, bright, handmade.",
  style_tags: ["Knitwear"],
  avatar_path: null,
  seller_kind: null,
  is_verified_brand: false,
};

let mockOwnProfile: Profile | null = null;

jest.mock("@/lib/profiles", () => ({ getProfileByUsername: jest.fn(), avatarUrl: jest.fn() }));
jest.mock("@/lib/messages", () => ({ isBlockedByMe: jest.fn(), setBlocked: jest.fn() }));
jest.mock("@/lib/follows", () => ({ getFollowSummary: jest.fn(), setFollowing: jest.fn() }));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/rules", () => ({ ...jest.requireActual("@/lib/rules"), getPublishedRules: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({ ...jest.requireActual("@/lib/wardrobe"), getWardrobePieces: jest.fn() }));
jest.mock("@/lib/posts", () => ({
  ...jest.requireActual("@/lib/posts"),
  getPostsBy: jest.fn(),
  postPhotoUrl: (path: string) => `https://posts.test/${path}`,
}));
jest.mock("@/lib/session", () => ({ useSession: () => ({ profile: mockOwnProfile }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ username: "hattieblake" }),
}));

const getProfile = jest.mocked(getProfileByUsername);

beforeEach(() => {
  jest.clearAllMocks();
  mockOwnProfile = null;
  jest.mocked(isBlockedByMe).mockResolvedValue({ ok: true, value: false });
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getPublishedRules).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(setBlocked).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getFollowSummary).mockResolvedValue({ ok: true, value: { followers: 12, following: 3, followedByMe: false } });
  jest.mocked(setFollowing).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getPostsBy).mockResolvedValue({ ok: true, value: [] });
});

test("a profile shows the name, username, style tags and bio", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.getByText("@hattieblake")).toBeOnTheScreen();
  expect(screen.getByText("Knitwear")).toBeOnTheScreen();
  expect(screen.getByText("Soft, bright, handmade.")).toBeOnTheScreen();
  expect(screen.getByLabelText("Hattie Blake has no profile photo")).toBeOnTheScreen();
});

test("someone else's profile has no edit button", async () => {
  mockOwnProfile = { ...hattie, id: "someone-else", username: "maya" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await screen.findByRole("header", { name: "Hattie Blake" });
  expect(screen.queryByRole("button", { name: "Edit profile" })).not.toBeOnTheScreen();
});

test("my own profile has an edit button", async () => {
  mockOwnProfile = hattie;
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("button", { name: "Edit profile" })).toBeOnTheScreen();
});

test("an unknown username says no one has it", async () => {
  getProfile.mockResolvedValue({ ok: true, value: null });
  await render(<ProfileScreen />);

  expect(await screen.findByText("There's no one with the username @hattieblake.")).toBeOnTheScreen();
});

test("a loading failure shows the error", async () => {
  getProfile.mockResolvedValue({ ok: false, message: "Something went wrong. Try again." });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
});

test("I can block someone from their profile, after being told what it does, and unblock them", async () => {
  mockOwnProfile = { ...hattie, id: "someone-else", username: "maya" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await fireEvent.press(await screen.findByRole("button", { name: "Block" }));
  expect(screen.getByText(/They won't be able to see your profile or listings, message you or make offers./)).toBeOnTheScreen();
  expect(setBlocked).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Block" }));
  expect(setBlocked).toHaveBeenCalledWith("hattie-id", true);

  await fireEvent.press(await screen.findByRole("button", { name: "Unblock" }));
  expect(setBlocked).toHaveBeenCalledWith("hattie-id", false);
  expect(await screen.findByRole("button", { name: "Block" })).toBeOnTheScreen();
});

test("my own profile has no block button", async () => {
  mockOwnProfile = hattie;
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  await screen.findByRole("button", { name: "Edit profile" });
  expect(screen.queryByRole("button", { name: "Block" })).not.toBeOnTheScreen();
});

test("I follow someone from their profile and their follower count goes up", async () => {
  mockOwnProfile = { ...hattie, id: "maya-id", username: "maya" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByText("12 followers · 3 following")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Follow" }));

  expect(setFollowing).toHaveBeenCalledWith("maya-id", "hattie-id", true);
  expect(await screen.findByText("13 followers · 3 following")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Following" })).toBeOnTheScreen();
});

const post = (id: string, kind: PostSummary["kind"], title: string): PostSummary => ({
  id,
  kind,
  title,
  caption: "",
  body: "Words",
  style_tags: [],
  published_at: "2026-12-12T10:00:00Z",
  author: null,
  post_media: [],
    post_videos: null,
});

test("a creator's page shows their guides first, then their other posts, under Inspiration", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPostsBy).mockResolvedValue({
    ok: true,
    value: [post("a1", "article", "Investment pieces"), post("g1", "guide", "Knitwear gifting guide")],
  });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Inspiration" })).toBeOnTheScreen();
  const titles = screen.getAllByText(/Knitwear gifting guide|Investment pieces/).map((node) => node.props.children);
  expect(titles).toEqual(["Knitwear gifting guide", "Investment pieces"]);
  expect(getPostsBy).toHaveBeenCalledWith(hattie.id);
});

test("a creator with no posts says so", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByText("No posts yet.")).toBeOnTheScreen();
  expect(screen.queryByText("Guides")).toBeNull();
});

test("a profile shows the wardrobe pieces its owner made public", async () => {
  const piece = (id: string, category: string, isPublic: boolean, archived = false): WardrobePiece => ({
    id,
    status: "saved",
    aiStatus: "drafted",
    category,
    colours: ["Blue"],
    fabric: "Wool",
    pattern: null,
    brandId: null,
    brandName: null,
    isFavourite: false,
    isPublic,
    archived,
    frontPhotoUrl: null,
    photoPaths: [`u/${id}_front.jpg`, `u/${id}_back.jpg`],
  });
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [piece("p1", "Coats and jackets", true), piece("p2", "Jeans", false), piece("p3", "Dresses", true, true)],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Show rules and pieces" }));

  expect(await screen.findByText("Coats and jackets")).toBeOnTheScreen();
  expect(screen.getByText("Blue · Wool")).toBeOnTheScreen();
  expect(screen.queryByText("Jeans")).toBeNull();
  expect(screen.queryByText("Dresses")).toBeNull();
  expect(getWardrobePieces).toHaveBeenCalledWith("hattie-id");
});

test("a profile shows the rules its owner published, by group", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPublishedRules).mockResolvedValue({
    ok: true,
    value: [
      { id: "r1", group: "Colours", body: "Cobalt", swatch: "#2340D9", suggested: false },
      { id: "r2", group: "Nevers", body: "Never buy acrylic knits", swatch: null, suggested: false },
    ],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Show rules and pieces" }));

  expect(await screen.findByText("Rules")).toBeOnTheScreen();
  expect(screen.getByText("Cobalt")).toBeOnTheScreen();
  expect(screen.getByText("Never buy acrylic knits")).toBeOnTheScreen();
  expect(screen.queryByText("Fits")).toBeNull();
  expect(getPublishedRules).toHaveBeenCalledWith("hattie-id");
});

test("published rules show as pictures, with nevers crossed", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPublishedRules).mockResolvedValue({
    ok: true,
    value: [
      { id: "r1", group: "Patterns", body: "Classic checks", swatch: null, suggested: false },
      { id: "r2", group: "Nevers", body: "Never buy acrylic knits", swatch: null, suggested: false },
    ],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Show rules and pieces" }));

  expect(await screen.findByLabelText("Classic checks")).toBeOnTheScreen();
  expect(screen.getAllByTestId("picture-photo")).toHaveLength(1);
  expect(screen.getByLabelText("Never: Never buy acrylic knits")).toBeOnTheScreen();
});

test("the Wardrobe card shows the bio, the colour palette and photos of public pieces", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPublishedRules).mockResolvedValue({
    ok: true,
    value: [{ id: "r1", group: "Colours", body: "Cobalt", swatch: "#2340D9", suggested: false }],
  });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Wardrobe" })).toBeOnTheScreen();
  expect(screen.getByText("Soft, bright, handmade.")).toBeOnTheScreen();
  expect(screen.queryByText("Cobalt")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Show rules and pieces" }));
  expect(screen.getByText("Cobalt")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Hide rules and pieces" }));
  expect(screen.queryByText("Cobalt")).toBeNull();
});
