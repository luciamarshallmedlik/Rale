import { requestAiDraft } from "@/lib/ai-drafts";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** W2: a piece from my own wardrobe. Drafts come from filming; I check each one before it's saved. */
export type WardrobePiece = {
  id: string;
  status: "draft" | "saved";
  aiStatus: "pending" | "drafting" | "drafted" | "failed";
  category: string | null;
  colours: string[];
  fabric: string;
  pattern: string | null;
  brandId: number | null;
  brandName: string | null;
  isFavourite: boolean;
  isPublic: boolean;
  archived: boolean;
  frontPhotoUrl: string | null;
  photoPaths: [string, string];
};

export type WardrobeChanges = Pick<WardrobePiece, "category" | "colours" | "fabric" | "pattern" | "brandId">;

export const PATTERNS = ["Plain", "Stripes", "Spots", "Check", "Floral", "Animal print", "Graphic", "Other"];
export const MAX_COLOURS = 3;

const BUCKET = "wardrobe-photos";
const PHOTO_SECONDS = 60 * 60;
const LOAD_ERROR = "We couldn't load your wardrobe. Check your connection and try again.";
const SAVE_ERROR = "We couldn't save that. Check your connection and try again.";

// Each colour on RALE's list, as a swatch for the "From your wardrobe" palette.
const COLOUR_SWATCHES: Record<string, string> = {
  Black: "#151413",
  White: "#FFFFFF",
  Cream: "#F2EBDD",
  Grey: "#8C877F",
  Red: "#B3262E",
  Pink: "#E9C3BF",
  Orange: "#F2A93B",
  Yellow: "#E8D44A",
  Green: "#2E7D5B",
  Blue: "#2340D9",
  Purple: "#7B5EA7",
  Brown: "#7A4A2A",
  Metallic: "#C9B37E",
};

/** The swatch for one of RALE's colour names, if it has a single colour (Multi doesn't). */
export function colourSwatch(name: string): string | undefined {
  return COLOUR_SWATCHES[name];
}

/** D5: the RALE colour name closest to a swatch. Metallic is a finish, so a swatch is never matched to it. */
export function nearestColourName(hex: string): string | null {
  const rgb = (value: string) => [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16));
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return null;
  }
  const target = rgb(hex);
  const distance = (swatch: string) => rgb(swatch).reduce((sum, value, index) => sum + (value - target[index]) ** 2, 0);
  const [nearest] = Object.entries(COLOUR_SWATCHES)
    .filter(([name]) => name !== "Metallic")
    .sort(([, a], [, b]) => distance(a) - distance(b));
  return nearest?.[0] ?? null;
}

const STATUSES = ["draft", "saved"] as const;
const AI_STATUSES = ["pending", "drafting", "drafted", "failed"] as const;
const pick = <T extends string>(value: string, allowed: readonly T[], fallback: T): T => allowed.find((item) => item === value) ?? fallback;

/** True while the AI hasn't finished with a draft piece yet. */
export function isBeingDrafted(piece: WardrobePiece): boolean {
  return piece.aiStatus === "pending" || piece.aiStatus === "drafting";
}

/** The five colours I own most, as swatches, most worn first. Empty until I have saved pieces. */
export function wardrobePalette(pieces: WardrobePiece[]): string[] {
  const counts = new Map<string, number>();
  pieces
    .filter((piece) => piece.status === "saved")
    .flatMap((piece) => piece.colours)
    .forEach((colour) => counts.set(colour, (counts.get(colour) ?? 0) + 1));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([colour]) => COLOUR_SWATCHES[colour])
    .filter((swatch): swatch is string => swatch !== undefined)
    .slice(0, 5);
}

/** My own wardrobe, or (for someone else) only the pieces they made public. */
export async function getWardrobePieces(ownerId: string): Promise<Result<WardrobePiece[]>> {
  const { data, error } = await supabase
    .from("wardrobe_pieces")
    .select("id, status, ai_status, category, colours, fabric, pattern, brand_id, front_photo_path, back_photo_path, is_favourite, is_public, archived_at, brand:brands(name)")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Loading the wardrobe failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  const photos = data.length === 0 ? [] : await signedPhotoUrls(data.map((row) => row.front_photo_path));
  return {
    ok: true,
    value: data.map((row, index) => ({
      id: row.id,
      status: pick(row.status, STATUSES, "draft"),
      aiStatus: pick(row.ai_status, AI_STATUSES, "failed"),
      category: row.category,
      colours: row.colours,
      fabric: row.fabric ?? "",
      pattern: row.pattern,
      brandId: row.brand_id,
      brandName: row.brand?.name ?? null,
      isFavourite: row.is_favourite,
      isPublic: row.is_public,
      archived: row.archived_at !== null,
      frontPhotoUrl: photos[index] ?? null,
      photoPaths: [row.front_photo_path, row.back_photo_path],
    })),
  };
}

export type SharedPiece = { id: string; ownerId: string; photoUrl: string | null; colours: string[]; fabric: string };

/** The pieces these people have shared on their pages, oldest first, for Inspiration's rows. */
export async function getSharedPieces(ownerIds: string[]): Promise<Result<SharedPiece[]>> {
  if (ownerIds.length === 0) {
    return { ok: true, value: [] };
  }
  const { data, error } = await supabase
    .from("wardrobe_pieces")
    .select("id, owner_id, colours, fabric, front_photo_path")
    .in("owner_id", ownerIds)
    .eq("is_public", true)
    .eq("status", "saved")
    .is("archived_at", null)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Loading shared pieces failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  const photos = data.length === 0 ? [] : await signedPhotoUrls(data.map((row) => row.front_photo_path));
  return {
    ok: true,
    value: data.map((row, index) => ({ id: row.id, ownerId: row.owner_id, photoUrl: photos[index] ?? null, colours: row.colours, fabric: row.fabric ?? "" })),
  };
}

// The photos are private, so each is shown through a link that works for an hour.
export async function signedPhotoUrls(paths: string[]): Promise<(string | null)[]> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, PHOTO_SECONDS);
  if (error) {
    console.error("Linking wardrobe photos failed", error);
    return paths.map(() => null);
  }
  return data.map((item) => item.signedUrl ?? null);
}

export async function saveWardrobePiece(id: string, changes: WardrobeChanges): Promise<Result<null>> {
  const { error } = await supabase.rpc("save_wardrobe_piece", {
    p_piece_id: id,
    p_category: changes.category ?? "",
    p_colours: changes.colours,
    p_fabric: changes.fabric,
    p_pattern: changes.pattern ?? "",
    p_brand_id: changes.brandId ?? undefined,
  });
  if (error) {
    console.error("Saving a wardrobe piece failed", error);
    return { ok: false, message: error.code === "22023" ? error.message : SAVE_ERROR };
  }
  return { ok: true, value: null };
}

export async function deleteWardrobePiece(piece: WardrobePiece): Promise<Result<null>> {
  const { error } = await supabase.from("wardrobe_pieces").delete().eq("id", piece.id);
  if (error) {
    console.error("Deleting a wardrobe piece failed", error);
    return { ok: false, message: SAVE_ERROR };
  }
  // The piece is gone either way; a photo left behind is removed with the account and only logged.
  const removed = await supabase.storage.from(BUCKET).remove(piece.photoPaths);
  if (removed.error) {
    console.error("Deleting wardrobe photos failed", removed.error);
  }
  return { ok: true, value: null };
}

type Organising = { favourite: boolean } | { public: boolean } | { archived: boolean };

/** W3: favourite, make public or private, archive or bring back a piece. */
export async function organisePiece(id: string, change: Organising): Promise<Result<null>> {
  const update =
    "favourite" in change
      ? { is_favourite: change.favourite }
      : "public" in change
        ? { is_public: change.public }
        : { archived_at: change.archived ? new Date().toISOString() : null };
  const { error } = await supabase.from("wardrobe_pieces").update(update).eq("id", id);
  if (error) {
    console.error("Organising a wardrobe piece failed", error);
    return { ok: false, message: SAVE_ERROR };
  }
  return { ok: true, value: null };
}

/** What a piece is, in a line: "Blue · Wool · Arket". */
export function pieceDetails(piece: WardrobePiece): string {
  return [piece.colours.join(" and "), piece.fabric, piece.brandName].filter(Boolean).join(" · ");
}

/**
 * W3: copies a piece's photos into a new draft listing, described from its details so the AI fills in the rest.
 * The draft then waits in my drafts for me to check (S4), like any captured piece.
 */
export async function listPieceForSale(userId: string, piece: WardrobePiece): Promise<Result<null>> {
  // The same shape of name capture_piece expects for captured photos.
  const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const [front, back] = [`${userId}/${key}_front.jpg`, `${userId}/${key}_back.jpg`];
  const copies = await Promise.all([
    supabase.storage.from(BUCKET).copy(piece.photoPaths[0], front, { destinationBucket: "listing-photos" }),
    supabase.storage.from(BUCKET).copy(piece.photoPaths[1], back, { destinationBucket: "listing-photos" }),
  ]);
  const copyError = copies.find((copy) => copy.error)?.error;
  if (copyError) {
    console.error("Copying wardrobe photos to a listing failed", copyError);
    return { ok: false, message: SAVE_ERROR };
  }
  const description = [piece.brandName, piece.category, piece.colours.join(" and "), piece.fabric].filter(Boolean).join(". ");
  const { data: listingId, error } = await supabase.rpc("capture_piece", { p_front_photo_path: front, p_back_photo_path: back, p_transcript: description });
  if (error) {
    console.error("Creating a listing from a wardrobe piece failed", error);
    return { ok: false, message: error.code === "54000" ? error.message : SAVE_ERROR };
  }
  requestAiDraft(listingId);
  return { ok: true, value: null };
}

/** W8: an estimate of what my saved wardrobe could sell for, from prices paid on RALE for similar pieces. */
export type WardrobeValue = { estimatePence: number; counted: number; leftOut: number };

export async function getWardrobeValue(): Promise<Result<WardrobeValue>> {
  const { data, error } = await supabase.rpc("my_wardrobe_value").single();
  if (error) {
    console.error("Loading wardrobe value failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: { estimatePence: data.estimate_pence, counted: data.counted, leftOut: data.left_out } };
}
