import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Wardrobe from "@/app/(app)/wardrobe";
import { getReferences } from "@/lib/references";
import { getSavedListings } from "@/lib/saved";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

beforeEach(() => {
  jest.mocked(getReferences).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
});

jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({ getWardrobePieces: jest.fn() }));

const piece = (id: string, status: WardrobePiece["status"], category: string | null): WardrobePiece => ({
  id,
  status,
  aiStatus: "drafted",
  category,
  colours: [],
  fabric: "",
  pattern: null,
  brandId: null,
  frontPhotoUrl: `https://photos.test/${id}.jpg`,
  photoPaths: [`u1/${id}_front.jpg`, `u1/${id}_back.jpg`],
});

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

jest.mock("@/lib/saved", () => ({
  getSavedListings: jest.fn(),
  useSavedIds: () => ({ savedIds: new Set(["blouse-id"]), toggleSave: jest.fn(), error: null }),
}));
jest.mock("@/lib/listings", () => ({
  ...jest.requireActual("@/lib/listings"),
  photoUrl: (path: string) => `https://photos.test/${path}`,
}));
jest.mock("@/lib/references", () => ({ getReferences: jest.fn() }));
jest.mock("@/lib/posts", () => ({ ...jest.requireActual("@/lib/posts"), postPhotoUrl: (path: string) => `https://posts.test/${path}` }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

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
  await render(<Wardrobe />);

  expect(await screen.findByText("Frill collar pink blouse")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Unsave Frill collar pink blouse" })).toBeOnTheScreen();
  expect(getSavedListings).toHaveBeenCalledWith("u1");
});

test("Wardrobe → Saved says when nothing is saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  expect(await screen.findByText("Nothing saved here yet")).toBeOnTheScreen();
});

test("Wardrobe has a Purchases button that opens my purchases", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  await fireEvent.press(await screen.findByRole("button", { name: "Purchases" }));

  expect(router.push).toHaveBeenCalledWith("/purchases");
});

test("Wardrobe → References shows the posts I saved", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getReferences).mockResolvedValue({
    ok: true,
    value: [
      {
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
    ],
  });
  await render(<Wardrobe />);

  expect(await screen.findByText("How to buy investment pieces")).toBeOnTheScreen();
  expect(screen.getByText("Hattie Blake")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "How to buy investment pieces" }));
  expect(router.push).toHaveBeenCalledWith("/post/post-id");
});

test("Wardrobe → Pieces shows my saved pieces and how many are waiting to be checked", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [piece("p1", "saved", "Knitwear"), piece("p2", "draft", null), piece("p3", "draft", null)],
  });
  await render(<Wardrobe />);

  expect(await screen.findByText("Knitwear")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("link", { name: "2 pieces to check" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe-drafts");
  expect(screen.getByRole("button", { name: "Film more pieces" })).toBeOnTheScreen();
});

test("Wardrobe → Pieces invites me to film my wardrobe when it's empty", async () => {
  jest.mocked(getSavedListings).mockResolvedValue({ ok: true, value: [] });
  await render(<Wardrobe />);

  expect(await screen.findByText("Film your wardrobe and your pieces will appear here")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Film your wardrobe" })).toBeOnTheScreen();
});
