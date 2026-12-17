import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Wardrobe from "@/app/(app)/wardrobe";
import { getMyFitting, skipFitting } from "@/lib/fitting";
import { getPostsBy } from "@/lib/posts";
import { getReferenceCards } from "@/lib/references";
import { addRule } from "@/lib/rules";
import { getSavedListings } from "@/lib/saved";
import { getFollowers, getFollowing, setFollowing } from "@/lib/follows";
import { deleteWardrobePiece, getWardrobePieces, listPieceForSale, organisePiece, pieceDetails, type WardrobePiece } from "@/lib/wardrobe";

beforeEach(() => {
  jest.mocked(getReferenceCards).mockResolvedValue({ ok: true, value: [] });
  jest.clearAllMocks();
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getFollowing).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(organisePiece).mockResolvedValue({ ok: true, value: null });
  jest.mocked(deleteWardrobePiece).mockResolvedValue({ ok: true, value: null });
  jest.mocked(listPieceForSale).mockResolvedValue({ ok: true, value: null });
});

jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({
  ...jest.requireActual("@/lib/wardrobe"),
  getWardrobePieces: jest.fn(),
  organisePiece: jest.fn(),
  deleteWardrobePiece: jest.fn(),
  listPieceForSale: jest.fn(),
}));
jest.mock("@/lib/follows", () => ({ getFollowing: jest.fn(), getFollowers: jest.fn(), setFollowing: jest.fn() }));

const piece = (id: string, status: WardrobePiece["status"], category: string | null): WardrobePiece => ({
  id,
  status,
  aiStatus: "drafted",
  category,
  colours: [],
  fabric: "",
  pattern: null,
  brandId: null,
  brandName: "Arket",
  isFavourite: false,
  isPublic: false,
  archived: false,
  frontPhotoUrl: `https://photos.test/${id}.jpg`,
  photoPaths: [`u1/${id}_front.jpg`, `u1/${id}_back.jpg`],
});

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/fitting", () => ({
  ...jest.requireActual("@/lib/fitting"),
  getMyFitting: jest.fn(() => Promise.resolve({ ok: true, value: null })),
  skipFitting: jest.fn(),
}));

jest.mock("@/lib/saved", () => ({
  getSavedListings: jest.fn(),
  useSavedIds: () => ({ savedIds: new Set(["blouse-id"]), toggleSave: jest.fn(), error: null }),
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/references", () => ({ ...jest.requireActual("@/lib/references"), getReferenceCards: jest.fn() }));
jest.mock("@/lib/rules", () => ({
  ...jest.requireActual("@/lib/rules"),
  addRule: jest.fn(),
  getRules: () => Promise.resolve({ ok: true, value: [] }),
  getRulesPublic: () => Promise.resolve({ ok: true, value: true }),
}));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), getPostsBy: jest.fn(), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
const mockSession = { session: { user: { id: "u1" } }, profile: { seller_kind: "individual" } };
jest.mock("@/lib/session", () => ({ useSession: () => mockSession }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

async function renderOnPieces() {
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: "Pieces" }));
}

test("Wardrobe → Saved shows the pieces I saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({
    ok: true,
    value: [
      {
        id: "blouse-id",
        title: "Frill collar pink blouse",
        price_pence: 1000,
        size: "12",
        delivery_speeds: ["standard"],
        front_photo_path: "seller/blouse.jpg",
        status: "live",
      },
    ],
  });
  await renderOnPieces();
  await fireEvent.press(await screen.findByRole("link", { name: "Saved" }));

  expect(await screen.findByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Unsave Frill collar pink blouse" })).toBeOnTheScreen();
  expect(getSavedListings).toHaveBeenCalledWith("u1");
});

test("Wardrobe → Saved says when nothing is saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await renderOnPieces();
  await fireEvent.press(await screen.findByRole("link", { name: "Saved" }));

  expect(await screen.findByText("Nothing saved here yet")).toBeOnTheScreen();
});

test("Wardrobe has a Purchases button that opens my purchases", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  await fireEvent.press(await screen.findByRole("button", { name: "Purchases" }));

  expect(router.push).toHaveBeenCalledWith("/purchases");
});

test("Wardrobe → References shows the posts I saved and what I like about them", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getReferenceCards).mockResolvedValue({
    ok: true,
    value: [
      {
        post: {
          id: "post-id",
          kind: "article",
          title: "How to buy investment pieces",
          caption: "",
          body: "The pieces that last are the ones that already have.",
          style_tags: [],
          published_at: "2026-12-12T10:00:00Z",
          author: { id: "hattie-id", username: "hattie", display_name: "Hattie Blake", avatar_path: null, style_tags: ["Knitwear"] },
          post_media: [],
          post_videos: null,
        },
        answers: { likesColour: true, colours: ["Red"], likesTexture: false, textures: [], likesShape: false, shapes: [] },
      },
    ],
  });
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: "References" }));

  expect(await screen.findByText("How to buy investment pieces")).toBeOnTheScreen();
  expect(screen.getByText("Hattie Blake")).toBeOnTheScreen();
  expect(screen.getByText("Colour")).toBeOnTheScreen();
  expect(screen.getByText("You like red.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "How to buy investment pieces" }));
  expect(router.push).toHaveBeenCalledWith("/post/post-id");
});

test("a reference can become one of my rules", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(addRule).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getReferenceCards).mockResolvedValue({
    ok: true,
    value: [
      {
        post: {
          id: "post-id",
          kind: "images",
          title: null,
          caption: "Red and cream",
          body: null,
          style_tags: [],
          published_at: "2026-12-12T10:00:00Z",
          author: null,
          post_media: [],
          post_videos: null,
        },
        answers: { likesColour: true, colours: [], likesTexture: false, textures: [], likesShape: false, shapes: [] },
      },
    ],
  });
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: "References" }));

  await fireEvent.press(await screen.findByRole("button", { name: "Turn into a rule" }));
  await fireEvent.changeText(screen.getByLabelText("Rule"), "Deep red against cream");
  await fireEvent.press(screen.getByRole("button", { name: "Add rule" }));

  expect(addRule).toHaveBeenCalledWith("Colours", "Deep red against cream");
  expect(await screen.findByText("Added to your rules")).toBeOnTheScreen();
});

test("Wardrobe → Pieces shows my saved pieces and how many are waiting to be checked", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [piece("p1", "saved", "Knitwear"), piece("p2", "draft", null), piece("p3", "draft", null)],
  });
  await renderOnPieces();

  expect(await screen.findByRole("button", { name: "More for Knitwear" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "2 pieces to check" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe-drafts");
  expect(screen.getByRole("button", { name: "Film more pieces" })).toBeOnTheScreen();
});

test("Wardrobe → Pieces invites me to film my wardrobe when it's empty", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await renderOnPieces();

  expect(await screen.findByText("Film your wardrobe and your pieces will appear here")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Film your wardrobe" })).toBeOnTheScreen();
});

test("Wardrobe has the prototype's tabs, starting on Rules", async () => {
  await render(<Wardrobe />);

  for (const tab of ["Rules", "Pieces", "Outfits", "References", "Uploads", "Creators", "Purchases"]) {
    expect(await screen.findByRole("button", { name: tab })).toBeOnTheScreen();
  }
  expect(screen.getByRole("button", { name: "Rules" })).toBeSelected();
});

test("Wardrobe → Creators shows who I follow", async () => {
  jest.mocked(getFollowing).mockResolvedValue({
    ok: true,
    value: [{ id: "h1", username: "hattie", display_name: "Hattie Blake", avatar_path: null, style_tags: ["Knitwear"] }],
  });
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: "Creators" }));

  await fireEvent.press(screen.getByRole("link", { name: "Hattie Blake" }));
  expect(router.push).toHaveBeenCalledWith("/profile/hattie");
});

test("Creators switches to my followers, and I can follow one back", async () => {
  jest.mocked(getFollowing).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getFollowers).mockResolvedValue({
    ok: true,
    value: [{ id: "z1", username: "zoe", display_name: "Zoe Price", avatar_path: null, style_tags: ["Tonal"] }],
  });
  jest.mocked(setFollowing).mockResolvedValue({ ok: true, value: null });
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: "Creators" }));
  expect(screen.getByText("Creators you follow will appear here")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Followers" }));
  expect(await screen.findByText("Zoe Price")).toBeOnTheScreen();
  expect(screen.getByText("Tonal")).toBeOnTheScreen();
  expect(screen.getByText("Follow back")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Follow Zoe Price" }));

  expect(setFollowing).toHaveBeenCalledWith(expect.any(String), "z1", true);
  expect(await screen.findByRole("button", { name: "Unfollow Zoe Price" })).toBeOnTheScreen();
});

test("Pieces sorts into categories, favourites and the archive", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [
      { ...piece("p1", "saved", "Knitwear"), isFavourite: true },
      piece("p2", "saved", "Jeans"),
      { ...piece("p3", "saved", "Coats and jackets"), archived: true },
    ],
  });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "Jeans" }));
  expect(screen.getByRole("button", { name: "More for Jeans" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "More for Knitwear" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "★ Favourites" }));
  expect(screen.getByRole("button", { name: "More for Knitwear" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "More for Jeans" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Archived" }));
  expect(screen.getByRole("button", { name: "More for Coats and jackets" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "More for Knitwear" })).toBeNull();
});

test("a piece's menu favourites it, makes it public and archives it", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [piece("p1", "saved", "Knitwear")] });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "Favourite" }));
  expect(organisePiece).toHaveBeenCalledWith("p1", { favourite: true });
  expect(await screen.findByText("★")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "More for Knitwear" }));
  expect(screen.getByText("Private")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Make public" }));
  expect(organisePiece).toHaveBeenCalledWith("p1", { public: true });
  expect(screen.queryByText("Private")).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "Archive" }));
  expect(organisePiece).toHaveBeenCalledWith("p1", { archived: true });
  expect(await screen.findByText("No pieces here yet")).toBeOnTheScreen();
});

test("a piece's star favourites it, and the colour dots filter my pieces", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [{ ...piece("p1", "saved", "Knitwear"), colours: ["Blue"] }, { ...piece("p2", "saved", "Jeans"), colours: ["Black"] }],
  });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "Favourite Knitwear" }));
  expect(organisePiece).toHaveBeenCalledWith("p1", { favourite: true });
  expect(await screen.findByRole("button", { name: "Remove from favourites Knitwear" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Blue" }));
  expect(screen.getByRole("button", { name: "More for Knitwear" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "More for Jeans" })).toBeNull();
});

test("deleting a piece can be undone, and otherwise goes for good", async () => {
  jest.useFakeTimers();
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [piece("p1", "saved", "Knitwear"), piece("p2", "saved", "Jeans")] });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
  expect(screen.getByText("Piece deleted")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("button", { name: "More for Knitwear" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "More for Jeans" }));
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
  expect(deleteWardrobePiece).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(deleteWardrobePiece).toHaveBeenCalledWith(expect.objectContaining({ id: "p2" }));
  expect(deleteWardrobePiece).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Piece deleted")).toBeNull();
  jest.useRealTimers();
});

test("listing a piece for sale makes a draft listing to check", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [piece("p1", "saved", "Knitwear")] });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "List for sale" }));
  expect(listPieceForSale).toHaveBeenCalledWith("u1", expect.objectContaining({ id: "p1" }));
  await fireEvent.press(await screen.findByRole("link", { name: "Added to your drafts. Check it before it goes live." }));
  expect(router.push).toHaveBeenCalledWith("/drafts");
});

test("someone who hasn't chosen a seller type is asked first", async () => {
  mockSession.profile.seller_kind = null as unknown as string;
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [piece("p1", "saved", "Knitwear")] });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "List for sale" }));
  expect(router.push).toHaveBeenCalledWith("/seller-kind");
  expect(listPieceForSale).not.toHaveBeenCalled();
  mockSession.profile.seller_kind = "individual";
});

test("a piece shows its colours, fabric and brand", () => {
  expect(pieceDetails({ ...piece("p1", "saved", "Knitwear"), colours: ["Blue", "Cream"], fabric: "Wool" })).toBe("Blue and Cream · Wool · Arket");
});

test("from a saved piece in my wardrobe I can create an outfit", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [piece("p1", "saved", "Knitwear")] });
  await renderOnPieces();

  await fireEvent.press(await screen.findByRole("button", { name: "More for Knitwear" }));
  await fireEvent.press(screen.getByRole("button", { name: "Create an outfit" }));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/create-outfit", params: { piece: "p1" } });
});

test("Uploads opens a new post as photos or video, an article or a guide", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getPostsBy).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  await fireEvent.press(await screen.findByRole("button", { name: "Uploads" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Upload photos or video" }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/new-post", params: { kind: "images" } });
  await fireEvent.press(screen.getByRole("button", { name: "Write an article" }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/new-post", params: { kind: "article" } });
  await fireEvent.press(screen.getByRole("button", { name: "Create a guide" }));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/new-post", params: { kind: "guide" } });
});

test("someone who hasn't taken the Fitting is invited at the top of the Wardrobe, and Not now hides the invitation", async () => {
  jest.mocked(skipFitting).mockResolvedValue({ ok: true, value: null });
  await render(<Wardrobe />);

  expect(await screen.findByRole("header", { name: "The Fitting" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(router.push).toHaveBeenCalledWith("/fitting");

  await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
  expect(skipFitting).toHaveBeenCalled();
  expect(screen.queryByRole("header", { name: "The Fitting" })).toBeNull();
});

test("someone who finished or skipped the Fitting isn't asked again in the Wardrobe", async () => {
  jest.mocked(getMyFitting).mockResolvedValueOnce({ ok: true, value: { answers: {}, finishedAt: null, skippedAt: "2026-12-14T10:00:00Z" } });
  await render(<Wardrobe />);

  await screen.findByRole("button", { name: "Pieces" });
  expect(screen.queryByRole("header", { name: "The Fitting" })).toBeNull();
});

test("opening a rules group shows a back button before the tabs instead of a Rules link", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);
  expect(screen.queryByRole("button", { name: "Back to rules" })).toBeNull();

  await fireEvent.press(await screen.findByRole("button", { name: /^Colours/ }));

  expect(screen.queryByText("‹ Rules")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Back to rules" }));
  expect(await screen.findByRole("button", { name: /^Colours/ })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Back to rules" })).toBeNull();
});

test("choosing another tab closes the open rules group", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);
  await fireEvent.press(await screen.findByRole("button", { name: /^Colours/ }));

  await fireEvent.press(screen.getByRole("button", { name: "Pieces" }));
  await fireEvent.press(screen.getByRole("button", { name: "Rules" }));

  expect(await screen.findByRole("button", { name: /^Colours/ })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Back to rules" })).toBeNull();
});
