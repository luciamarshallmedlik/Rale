import { fireEvent, render, screen } from "@testing-library/react-native";

import ProfileScreen from "@/app/(app)/profile/[username]";
import { getFollowSummary, setFollowing } from "@/lib/follows";
import { getListingsBy } from "@/lib/listings";
import { isBlockedByMe, setBlocked } from "@/lib/messages";
import { getOutfits } from "@/lib/outfits";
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
let mockParams: { username: string; id?: string } = { username: "hattieblake" };

jest.mock("@/lib/profiles", () => ({ getProfileByUsername: jest.fn(), avatarUrl: jest.fn() }));
jest.mock("@/lib/messages", () => ({ isBlockedByMe: jest.fn(), setBlocked: jest.fn() }));
jest.mock("@/lib/follows", () => ({
  getFollowSummary: jest.fn(),
  setFollowing: jest.fn(),
  getFollowing: jest.fn(async () => ({ ok: true, value: [] })),
  getFollowers: jest.fn(async () => ({ ok: true, value: [] })),
}));
jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), getListingsBy: jest.fn() }));
jest.mock("@/lib/saved", () => ({ useSavedIds: () => ({ savedIds: new Set(), toggleSave: jest.fn(), error: null }) }));
jest.mock("@/lib/outfits", () => ({ ...jest.requireActual("@/lib/outfits"), getOutfits: jest.fn() }));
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
  useLocalSearchParams: () => mockParams,
}));

const getProfile = jest.mocked(getProfileByUsername);

beforeEach(() => {
  jest.clearAllMocks();
  mockOwnProfile = null;
  mockParams = { username: "hattieblake" };
  jest.mocked(isBlockedByMe).mockResolvedValue({ ok: true, value: false });
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getPublishedRules).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(setBlocked).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getFollowSummary).mockResolvedValue({ ok: true, value: { followers: 12, following: 3, followedByMe: false } });
  jest.mocked(setFollowing).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getPostsBy).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getOutfits).mockResolvedValue({ ok: true, value: [] });
});

test("a profile is laid out like my Wardrobe: their name, username and bio, then Posts, Rules, Pieces, Outfits and For Sale, with no Creators tab", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(screen.getByText("Hattie’s", { exact: false })).toBeOnTheScreen();
  expect(screen.getByText("@hattieblake")).toBeOnTheScreen();
  for (const tab of ["Posts", "Rale", "Pieces", "Outfits", "For Sale"]) {
    expect(screen.getByRole("button", { name: tab })).toBeOnTheScreen();
  }
  expect(screen.queryByRole("button", { name: "Creators" })).toBeNull();
  expect(screen.getByRole("button", { name: "Posts", selected: true })).toBeOnTheScreen();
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

test("a creator's Posts tab shows their posts newest first", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPostsBy).mockResolvedValue({
    ok: true,
    value: [post("v1", "long_video", "Styling my mohair"), post("v2", "short_video", "Knitwear twirl")],
  });
  await render(<ProfileScreen />);

  await screen.findByText("Styling my mohair");
  const titles = screen.getAllByText(/Styling my mohair|Knitwear twirl/).map((node) => node.props.children);
  expect(titles).toEqual(["Styling my mohair", "Knitwear twirl"]);
  expect(getPostsBy).toHaveBeenCalledWith(hattie.id);
});

test("a creator with no posts says so", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByText("No posts yet")).toBeOnTheScreen();
  expect(screen.queryByText("Guides")).toBeNull();
});

test("Pieces shows only the wardrobe pieces its owner made public, with no buttons to change them", async () => {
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
  await fireEvent.press(await screen.findByRole("button", { name: "Pieces" }));

  expect(await screen.findByText("Blue · Wool")).toBeOnTheScreen();
  expect(screen.getAllByText("Coats and jackets").length).toBeGreaterThan(0);
  expect(screen.queryByText("Jeans")).toBeNull();
  expect(screen.queryByText("Dresses")).toBeNull();
  expect(screen.queryByRole("button", { name: /^More for/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Archived" })).toBeNull();
  expect(screen.queryByText("Film your wardrobe")).toBeNull();
  expect(getWardrobePieces).toHaveBeenCalledWith("hattie-id");
});

test("Rale shows the rules its owner published, as cards that open read only", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getPublishedRules).mockResolvedValue({
    ok: true,
    value: [
      { id: "r1", group: "Colours", body: "Cobalt", swatch: "#2340D9", suggested: false },
      { id: "r2", group: "Nevers", body: "Never buy acrylic knits", swatch: null, suggested: false },
    ],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Rale" }));

  expect(await screen.findByText("Cobalt")).toBeOnTheScreen();
  expect(screen.queryByText("Knitwear.")).toBeNull();
  expect(screen.queryByRole("link", { name: /Fitting|Start|Edit/ })).toBeNull();
  expect(getPublishedRules).toHaveBeenCalledWith("hattie-id");

  await fireEvent.press(screen.getByRole("button", { name: "Nevers" }));
  expect(screen.getByLabelText("Never: Never buy acrylic knits")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Add a rule to Nevers")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
});

test("Outfits shows only the outfits they've shared, with no buttons to change them", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  const pieces = [
    { kind: "mine" as const, id: "w1", name: "Knitwear", photoUrl: null },
    { kind: "listing" as const, id: "l1", name: "Linen shirt", photoUrl: null, pricePence: 4000, forSale: true },
  ];
  jest.mocked(getOutfits).mockResolvedValue({
    ok: true,
    value: [
      { id: "o1", occasionId: null, isPublic: true, pieces },
      { id: "o2", occasionId: null, isPublic: false, pieces: [pieces[0]] },
    ],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "Outfits" }));

  expect(await screen.findByText("Knitwear with Linen shirt")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Outfit 2")).toBeNull();
  expect(screen.getByText("Their wardrobe")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /^(Delete|Share)/ })).toBeNull();
  expect(getOutfits).toHaveBeenCalledWith("hattie-id");
});

test("For sale shows what they're selling now, or says there's nothing", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getListingsBy).mockResolvedValue({
    ok: true,
    value: [{ id: "l1", title: "Mohair cardigan", price_pence: 3500, size: "10", delivery_speeds: ["standard"], front_photo_path: null, status: "live" }],
  });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "For Sale" }));

  expect(await screen.findByText("Mohair cardigan")).toBeOnTheScreen();
  expect(screen.getByText("£35")).toBeOnTheScreen();
  expect(getListingsBy).toHaveBeenCalledWith("hattie-id");
});

test("For sale with nothing listed says so", async () => {
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  jest.mocked(getListingsBy).mockResolvedValue({ ok: true, value: [] });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole("button", { name: "For Sale" }));

  expect(await screen.findByText("Nothing for sale yet")).toBeOnTheScreen();
});

test("when the link carries their id, their posts, pieces, outfits and follows load at the same time as their profile", async () => {
  mockParams = { username: "hattieblake", id: "hattie-id" };
  getProfile.mockReturnValue(new Promise(() => undefined));
  await render(<ProfileScreen />);

  expect(getPostsBy).toHaveBeenCalledWith("hattie-id");
  expect(getWardrobePieces).toHaveBeenCalledWith("hattie-id");
  expect(getOutfits).toHaveBeenCalledWith("hattie-id");
  expect(jest.mocked(getFollowSummary).mock.calls[0][0]).toBe("hattie-id");
  expect(isBlockedByMe).toHaveBeenCalledWith("hattie-id");
});

test("if the id in the link isn't the username's, the page shows the person the username belongs to", async () => {
  mockParams = { username: "hattieblake", id: "someone-old" };
  getProfile.mockResolvedValue({ ok: true, value: hattie });
  await render(<ProfileScreen />);

  expect(await screen.findByRole("header", { name: "Hattie Blake" })).toBeOnTheScreen();
  expect(getPostsBy).toHaveBeenLastCalledWith("hattie-id");
});

test("a link with an id for a username that doesn't exist says so", async () => {
  mockParams = { username: "nobody", id: "gone-id" };
  getProfile.mockResolvedValue({ ok: true, value: null });
  await render(<ProfileScreen />);

  expect(await screen.findByText("There's no one with the username @nobody.")).toBeOnTheScreen();
});
