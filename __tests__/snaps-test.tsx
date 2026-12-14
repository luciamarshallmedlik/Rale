import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { SnapsSession } from "@/components/snaps-session";

const mockAdd = jest.fn();
const mockDictation = { text: "", error: null, listening: true, start: jest.fn(), stop: jest.fn(), transcript: jest.fn(() => "") };
let mockPhotoNumber = 0;

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("expo-keep-awake", () => ({ useKeepAwake: jest.fn() }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("expo-camera", () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CameraView: forwardRef(function MockCamera(_props: object, ref) {
      useImperativeHandle(ref, () => ({ takePictureAsync: async () => ({ uri: `file://photo-${++mockPhotoNumber}.jpg` }) }));
      return <View />;
    }),
  };
});
jest.mock("@/lib/capture-queue", () => ({ compressPhoto: async (uri: string) => uri, newPieceKey: () => "key" }));
jest.mock("@/lib/drafts", () => ({ getDraftOptions: async () => ({ ok: true, value: { brands: [{ name: "Arket" }] } }) }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("@/lib/use-capture-uploads", () => ({ useCaptureUploads: () => ({ waiting: 0, error: null, add: mockAdd }) }));
jest.mock("@/lib/use-dictation", () => ({ useDictation: () => mockDictation }));

beforeEach(() => {
  jest.clearAllMocks();
  mockPhotoNumber = 0;
  mockAdd.mockResolvedValue(undefined);
  mockDictation.text = "";
  mockDictation.transcript.mockReturnValue("");
});

async function snapTwoPieces() {
  await render(<SnapsSession />);
  for (const side of ["front", "back", "front", "back"]) {
    await fireEvent.press(await screen.findByRole("button", { name: `Take ${side} photo` }));
  }
}

test("I snap the front and back of each piece, then add the details one piece at a time", async () => {
  await snapTwoPieces();
  expect(screen.getByText("Snaps · 2 pieces")).toBeOnTheScreen();

  mockDictation.text = "Arket size 10 excellent condition navy wool £20";
  mockDictation.transcript.mockReturnValue("Arket size 10 excellent condition navy wool £20");
  await fireEvent.press(screen.getByRole("button", { name: "Add the details" }));
  expect(screen.getByText("Piece 1 of 2")).toBeOnTheScreen();
  expect(mockDictation.start).toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
  expect(mockAdd).toHaveBeenCalledWith({
    key: "key",
    frontUri: "file://photo-1.jpg",
    backUri: "file://photo-2.jpg",
    transcript: "Arket size 10 excellent condition navy wool £20",
    forWardrobe: false,
  });
  expect(screen.getByText("Piece 2 of 2")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
  expect(mockAdd).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledWith("/drafts");
});

test("a piece with missing details is flagged once before it's submitted anyway", async () => {
  await snapTwoPieces();
  await fireEvent.press(screen.getByRole("button", { name: "Add the details" }));

  await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
  expect(screen.getByRole("alert")).toBeOnTheScreen();
  expect(mockAdd).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
  expect(mockAdd).toHaveBeenCalledTimes(1);
});

test("I can't add details while a piece still needs its back photo, and can undo a photo", async () => {
  await render(<SnapsSession />);
  await fireEvent.press(await screen.findByRole("button", { name: "Take front photo" }));
  await fireEvent.press(screen.getByRole("button", { name: "Take back photo" }));
  await fireEvent.press(screen.getByRole("button", { name: "Take front photo" }));

  expect(screen.getByRole("button", { name: "Take the back first" })).toBeDisabled();
  await fireEvent.press(screen.getByRole("button", { name: "Undo last photo" }));
  expect(screen.getByRole("button", { name: "Add the details" })).toBeEnabled();
});

test("finishing early still saves every snapped piece, so nothing is lost", async () => {
  await snapTwoPieces();
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(mockAdd).toHaveBeenCalledTimes(2);
  expect(router.replace).toHaveBeenCalledWith("/drafts");
});
