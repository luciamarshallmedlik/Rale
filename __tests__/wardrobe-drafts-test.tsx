import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import WardrobeDrafts from "@/app/wardrobe-drafts";
import { FilmWardrobe } from "@/components/film-wardrobe";
import { requestWardrobeDraft } from "@/lib/ai-drafts";
import { requestCapturePermissions } from "@/lib/capture-permissions";
import { getDraftOptions } from "@/lib/drafts";
import { deleteWardrobePiece, getWardrobePieces, saveWardrobePiece, type WardrobePiece } from "@/lib/wardrobe";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("@/lib/ai-drafts", () => ({ requestWardrobeDraft: jest.fn() }));
jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/drafts", () => ({ getDraftOptions: jest.fn() }));
jest.mock("@/lib/wardrobe", () => ({
  ...jest.requireActual("@/lib/wardrobe"),
  getWardrobePieces: jest.fn(),
  saveWardrobePiece: jest.fn(),
  deleteWardrobePiece: jest.fn(),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import("react")>("react").useEffect(effect, [effect]),
}));

const draft = (fields: Partial<WardrobePiece> = {}): WardrobePiece => ({
  id: "p1",
  status: "draft",
  aiStatus: "drafted",
  category: "Knitwear",
  colours: ["Blue"],
  fabric: "Wool",
  pattern: "Plain",
  brandId: 7,
  brandName: "Arket",
  isFavourite: false,
  isPublic: false,
  archived: false,
  frontPhotoUrl: "https://photos.test/p1.jpg",
  photoPaths: ["u1/p1_front.jpg", "u1/p1_back.jpg"],
  ...fields,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getDraftOptions).mockResolvedValue({
    ok: true,
    value: {
      categories: ["Knitwear", "Jeans"],
      sizes: [],
      colours: ["Blue", "Cream", "Black", "Red"],
      conditions: [],
      brands: [
        { id: 7, name: "Arket", is_banned: false },
        { id: 9, name: "Banned Co", is_banned: true },
      ],
    },
  });
  jest.mocked(saveWardrobePiece).mockResolvedValue({ ok: true, value: null });
  jest.mocked(deleteWardrobePiece).mockResolvedValue({ ok: true, value: null });
});

test("the AI's details are filled in, I change them and save the piece to my wardrobe", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [draft(), { ...draft(), id: "saved", status: "saved" }] });
  await render(<WardrobeDrafts />);

  expect(await screen.findByText("1 piece to check")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Knitwear" })).toBeSelected();
  expect(screen.getByRole("button", { name: "Arket" })).toBeSelected();
  expect(screen.queryByRole("button", { name: "Banned Co" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Cream" }));
  await fireEvent.press(screen.getByRole("button", { name: "Stripes" }));
  await fireEvent.changeText(screen.getByLabelText("Fabric"), "Merino wool");
  await fireEvent.press(screen.getByRole("button", { name: "Save to my wardrobe" }));

  expect(saveWardrobePiece).toHaveBeenCalledWith("p1", { category: "Knitwear", colours: ["Blue", "Cream"], fabric: "Merino wool", pattern: "Stripes", brandId: 7 });
  expect(await screen.findByText("Nothing left to check. Your pieces are in your wardrobe.")).toBeOnTheScreen();
});

test("I can pick up to three colours", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [draft({ colours: ["Blue", "Cream", "Black"] })] });
  await render(<WardrobeDrafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "Red" }));
  expect(screen.getByRole("button", { name: "Red" })).not.toBeSelected();
});

test("a piece the AI couldn't fill in asks me for the details, and needs a category", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({
    ok: true,
    value: [draft({ aiStatus: "failed", category: null, colours: [], fabric: "", pattern: null, brandId: null })],
  });
  await render(<WardrobeDrafts />);

  expect(await screen.findByText("We couldn't fill this one in. Add the details yourself.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Save to my wardrobe" })).toBeDisabled();
  await fireEvent.press(screen.getByRole("button", { name: "Jeans" }));
  expect(screen.getByRole("button", { name: "Save to my wardrobe" })).toBeEnabled();
});

test("a piece still being filled in says so and asks the AI again", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [draft({ aiStatus: "pending" })] });
  await render(<WardrobeDrafts />);

  expect(await screen.findByText("Filling in the details")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Save to my wardrobe" })).toBeNull();
  expect(requestWardrobeDraft).toHaveBeenCalledWith("p1");
});

test("deleting a piece asks first", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [draft()] });
  await render(<WardrobeDrafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete this piece" }));
  expect(deleteWardrobePiece).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
  expect(deleteWardrobePiece).toHaveBeenCalledWith(expect.objectContaining({ id: "p1" }));
  expect(await screen.findByText("Nothing left to check. Your pieces are in your wardrobe.")).toBeOnTheScreen();
});

test("a failed save keeps the piece and says why", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [draft()] });
  jest.mocked(saveWardrobePiece).mockResolvedValue({ ok: false, message: "Choose up to 3 colours from the list." });
  await render(<WardrobeDrafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "Save to my wardrobe" }));
  expect(await screen.findByText("Choose up to 3 colours from the list.")).toBeOnTheScreen();
  expect(screen.getByText("1 piece to check")).toBeOnTheScreen();
});

test("Done takes me back to where I came from", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  await render(<WardrobeDrafts />);

  await fireEvent.press(await screen.findByRole("button", { name: "Done" }));
  expect(router.back).toHaveBeenCalled();
});

test("filming my wardrobe asks for the camera, then opens it for my wardrobe", async () => {
  jest.mocked(requestCapturePermissions).mockResolvedValue(true);
  await render(<FilmWardrobe />);

  await fireEvent.press(screen.getByRole("button", { name: "Film your wardrobe" }));
  expect(router.push).toHaveBeenCalledWith("/capture?for=wardrobe");
});

test("if I refuse the camera, I'm told how to turn it on", async () => {
  jest.mocked(requestCapturePermissions).mockResolvedValue(false);
  await render(<FilmWardrobe />);

  await fireEvent.press(screen.getByRole("button", { name: "Film your wardrobe" }));
  expect(await screen.findByRole("button", { name: "Open settings" })).toBeOnTheScreen();
  expect(router.push).not.toHaveBeenCalled();
});
