import AsyncStorage from "@react-native-async-storage/async-storage";

import { requestAiDraft, requestWardrobeDraft } from "@/lib/ai-drafts";
import { addToQueue, loadQueue, uploadQueue } from "@/lib/capture-queue";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/lib/ai-drafts", () => ({ requestAiDraft: jest.fn(), requestWardrobeDraft: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));

const mockUpload = jest.fn();
const mockBucket = jest.fn();
const mockRpc = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: {
    storage: {
      from: (bucket: string) => {
        mockBucket(bucket);
        return { upload: (...args: unknown[]) => mockUpload(...args) };
      },
    }, rpc: (...args: unknown[]) => mockRpc(...args) },
}));

const piece = { key: "abc123", frontUri: "file:///front.jpg", backUri: "file:///back.jpg", transcript: "Ganni, size 10" };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUpload.mockReset().mockResolvedValue({ error: null });
  mockRpc.mockReset();
  globalThis.fetch = jest.fn().mockResolvedValue({ arrayBuffer: async () => new ArrayBuffer(8) });
});

test("a captured piece uploads its photos, becomes a draft, and leaves the phone's queue", async () => {
  mockRpc.mockResolvedValue({ data: "listing-id", error: null });
  await addToQueue("u1", piece);

  expect(await uploadQueue("u1")).toEqual({ ok: true });

  expect(mockUpload).toHaveBeenCalledWith("u1/abc123_front.jpg", expect.any(ArrayBuffer), { contentType: "image/jpeg" });
  expect(mockUpload).toHaveBeenCalledWith("u1/abc123_back.jpg", expect.any(ArrayBuffer), { contentType: "image/jpeg" });
  expect(mockRpc).toHaveBeenCalledWith("capture_piece", {
    p_front_photo_path: "u1/abc123_front.jpg",
    p_back_photo_path: "u1/abc123_back.jpg",
    p_transcript: "Ganni, size 10",
  });
  expect(requestAiDraft).toHaveBeenCalledWith("listing-id");
  expect(await loadQueue("u1")).toEqual([]);
});

test("a filmed wardrobe piece goes to my private wardrobe photos and becomes a draft wardrobe piece", async () => {
  mockRpc.mockResolvedValue({ data: "piece-id", error: null });
  await addToQueue("u1", { ...piece, transcript: "Navy Arket jumper", forWardrobe: true });

  expect(await uploadQueue("u1")).toEqual({ ok: true });

  expect(mockBucket).toHaveBeenCalledWith("wardrobe-photos");
  expect(mockBucket).not.toHaveBeenCalledWith("listing-photos");
  expect(mockRpc).toHaveBeenCalledWith("capture_wardrobe_piece", {
    p_front_photo_path: "u1/abc123_front.jpg",
    p_back_photo_path: "u1/abc123_back.jpg",
    p_transcript: "Navy Arket jumper",
  });
  expect(requestWardrobeDraft).toHaveBeenCalledWith("piece-id");
  expect(requestAiDraft).not.toHaveBeenCalled();
  expect(await loadQueue("u1")).toEqual([]);
});

test("a piece that fails to upload stays saved on the phone to try again", async () => {
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockUpload.mockResolvedValue({ error: { message: "Network request failed" } });
  await addToQueue("u1", piece);

  const outcome = await uploadQueue("u1");

  expect(outcome).toMatchObject({ ok: false, retryable: true });
  expect(mockRpc).not.toHaveBeenCalled();
  expect(await loadQueue("u1")).toEqual([piece]);
});

test("retrying after a lost signal accepts photos that already reached the server", async () => {
  mockUpload.mockResolvedValue({ error: { message: "The resource already exists" } });
  mockRpc.mockResolvedValue({ data: "listing-id", error: null });
  await addToQueue("u1", piece);

  expect(await uploadQueue("u1")).toEqual({ ok: true });
  expect(await loadQueue("u1")).toEqual([]);
});

test("after today's limit the seller sees the server's message and the piece is kept", async () => {
  const limitMessage = "You've reached today's limit of 200 pieces. You can carry on tomorrow.";
  mockRpc.mockResolvedValue({ data: null, error: { code: "54000", message: limitMessage } });
  await addToQueue("u1", piece);

  expect(await uploadQueue("u1")).toEqual({ ok: false, message: limitMessage, retryable: false });
  expect(await loadQueue("u1")).toEqual([piece]);
});

test("pieces upload oldest first", async () => {
  mockRpc.mockResolvedValue({ data: "listing-id", error: null });
  await addToQueue("u1", piece);
  await addToQueue("u1", { ...piece, key: "def456" });

  await uploadQueue("u1");

  expect(mockRpc.mock.calls.map(([, args]) => args.p_front_photo_path)).toEqual([
    "u1/abc123_front.jpg",
    "u1/def456_front.jpg",
  ]);
});
