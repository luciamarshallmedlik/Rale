import AsyncStorage from "@react-native-async-storage/async-storage";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { requestAiDraft, requestWardrobeDraft } from "@/lib/ai-drafts";
import { supabase } from "@/lib/supabase";

/** One captured piece, kept on the phone until its draft listing (or, for W2, draft wardrobe piece) exists. */
export type CapturedPiece = {
  key: string;
  frontUri: string;
  backUri: string;
  transcript: string;
  forWardrobe?: boolean;
};

export type UploadOutcome =
  | { ok: true }
  | { ok: false; message: string; retryable: boolean };

const BUCKET = "listing-photos";
const WARDROBE_BUCKET = "wardrobe-photos";
const PHOTO_WIDTH = 1600;
const PHOTO_QUALITY = 0.7;
const GENERIC_ERROR = "We couldn't upload your last piece. It's saved on your phone and we'll try again.";

// Errors from capture_piece() that won't go away by retrying; their messages are written for users.
const FINAL_ERROR_CODES = new Set(["54000", "22023", "42501", "28000"]);

const queueKey = (userId: string) => `capture-queue:${userId}`;

export function newPieceKey(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Resizes and compresses a camera photo to about 500 KB, so uploads are quick on a phone signal. */
export async function compressPhoto(uri: string): Promise<string> {
  const rendered = await ImageManipulator.manipulate(uri).resize({ width: PHOTO_WIDTH }).renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: PHOTO_QUALITY });
  return saved.uri;
}

export async function loadQueue(userId: string): Promise<CapturedPiece[]> {
  const stored = await AsyncStorage.getItem(queueKey(userId));
  const pieces: CapturedPiece[] = stored ? JSON.parse(stored) : [];
  return pieces;
}

// Changes to the queue run one after another, so adding a piece never overwrites one being removed.
let queueChanges: Promise<unknown> = Promise.resolve();

function changeQueue(userId: string, change: (pieces: CapturedPiece[]) => CapturedPiece[]): Promise<void> {
  const next = queueChanges.then(async () => {
    const pieces = change(await loadQueue(userId));
    await AsyncStorage.setItem(queueKey(userId), JSON.stringify(pieces));
  });
  queueChanges = next.catch(() => undefined);
  return next;
}

export function addToQueue(userId: string, piece: CapturedPiece): Promise<void> {
  return changeQueue(userId, (pieces) => [...pieces, piece]);
}

async function uploadPhoto(bucket: string, path: string, uri: string): Promise<boolean> {
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: "image/jpeg" });
  // A retry after losing signal finds the photo already there, which is fine.
  if (error && !/already exists|Duplicate/i.test(error.message)) {
    console.error("Uploading capture photo failed", error);
    return false;
  }
  return true;
}

async function uploadPiece(userId: string, piece: CapturedPiece): Promise<UploadOutcome> {
  const frontPath = `${userId}/${piece.key}_front.jpg`;
  const backPath = `${userId}/${piece.key}_back.jpg`;
  try {
    const bucket = piece.forWardrobe ? WARDROBE_BUCKET : BUCKET;
    if (!(await uploadPhoto(bucket, frontPath, piece.frontUri)) || !(await uploadPhoto(bucket, backPath, piece.backUri))) {
      return { ok: false, message: GENERIC_ERROR, retryable: true };
    }
  } catch (error) {
    console.error("Reading capture photo failed", error);
    return { ok: false, message: GENERIC_ERROR, retryable: true };
  }

  const args = { p_front_photo_path: frontPath, p_back_photo_path: backPath, p_transcript: piece.transcript };
  const { data: draftId, error } = piece.forWardrobe
    ? await supabase.rpc("capture_wardrobe_piece", args)
    : await supabase.rpc("capture_piece", args);
  if (error) {
    if (FINAL_ERROR_CODES.has(error.code)) {
      return { ok: false, message: error.message, retryable: false };
    }
    console.error("Creating draft from capture failed", error);
    return { ok: false, message: GENERIC_ERROR, retryable: true };
  }
  if (piece.forWardrobe) {
    requestWardrobeDraft(draftId);
  } else {
    requestAiDraft(draftId);
  }
  return { ok: true };
}

/**
 * Uploads waiting pieces one at a time, oldest first, removing each once its draft exists.
 * Pieces added while it runs are uploaded too. Stops at the first failure so nothing is skipped;
 * the piece stays saved for the next try.
 */
export async function uploadQueue(userId: string): Promise<UploadOutcome> {
  for (let piece = (await loadQueue(userId))[0]; piece; piece = (await loadQueue(userId))[0]) {
    const outcome = await uploadPiece(userId, piece);
    if (!outcome.ok) {
      return outcome;
    }
    await changeQueue(userId, (pieces) => pieces.filter((waiting) => waiting.key !== piece.key));
  }
  return { ok: true };
}
