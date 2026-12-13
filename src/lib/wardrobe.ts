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

export async function getWardrobePieces(): Promise<Result<WardrobePiece[]>> {
  const { data, error } = await supabase
    .from("wardrobe_pieces")
    .select("id, status, ai_status, category, colours, fabric, pattern, brand_id, front_photo_path, back_photo_path")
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
      frontPhotoUrl: photos[index] ?? null,
      photoPaths: [row.front_photo_path, row.back_photo_path],
    })),
  };
}

// The photos are private, so each is shown through a link that works for an hour.
async function signedPhotoUrls(paths: string[]): Promise<(string | null)[]> {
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
