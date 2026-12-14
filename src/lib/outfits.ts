import { photoUrl, type Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";
import { signedPhotoUrls } from "@/lib/wardrobe";

/** W9: a piece in an outfit: one of mine, or a listing (for sale, or no longer). */
export type OutfitPiece =
  | { kind: "mine"; id: string; name: string; photoUrl: string | null }
  | { kind: "listing"; id: string; name: string; photoUrl: string | null; pricePence: number | null; forSale: boolean };

export type Outfit = { id: string; pieces: OutfitPiece[] };

export const MAX_ADDED = 3;
const LOAD_ERROR = "We couldn't load your outfits. Check your connection and try again.";

export async function getOutfits(): Promise<Result<Outfit[]>> {
  const { data, error } = await supabase
    .from("outfits")
    .select(
      "id, items:outfit_items(position, piece:wardrobe_pieces(id, category, front_photo_path), listing:listings(id, title, price_pence, status, front_photo_path))",
    )
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading outfits failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  const items = data.flatMap((outfit) => outfit.items);
  const minePaths = items.flatMap((item) => (item.piece ? [item.piece.front_photo_path] : []));
  const urls = minePaths.length === 0 ? [] : await signedPhotoUrls(minePaths);
  const mineUrl = new Map(minePaths.map((path, index) => [path, urls[index] ?? null]));

  return {
    ok: true,
    value: data.map((outfit) => ({
      id: outfit.id,
      pieces: [...outfit.items]
        .sort((a, b) => a.position - b.position)
        .flatMap((item): OutfitPiece[] => {
          if (item.piece) {
            const { id, category, front_photo_path } = item.piece;
            return [{ kind: "mine", id, name: category ?? "Your piece", photoUrl: mineUrl.get(front_photo_path) ?? null }];
          }
          if (item.listing) {
            const { id, title, price_pence, status, front_photo_path } = item.listing;
            return [
              { kind: "listing", id, name: title, photoUrl: front_photo_path ? photoUrl(front_photo_path) : null, pricePence: price_pence, forSale: status === "live" },
            ];
          }
          return [];
        }),
    })),
  };
}

export async function saveOutfit(wardrobePieceIds: string[], listingIds: string[]): Promise<Result<null>> {
  const { error } = await supabase.rpc("save_outfit", { p_wardrobe_piece_ids: wardrobePieceIds, p_listing_ids: listingIds });
  if (error) {
    console.error("Saving outfit failed", error);
    const message =
      error.code === "42501"
        ? "One of these pieces can't go in an outfit any more. It may have just sold."
        : error.code === "54000"
          ? error.message
          : "We couldn't save your outfit. Try again.";
    return { ok: false, message };
  }
  return { ok: true, value: null };
}

export async function deleteOutfit(id: string): Promise<Result<null>> {
  const { error } = await supabase.from("outfits").delete().eq("id", id);
  if (error) {
    console.error("Deleting outfit failed", error);
    return { ok: false, message: "We couldn't delete your outfit. Try again." };
  }
  return { ok: true, value: null };
}

/** The listings in an outfit I can still buy, and what they cost together. */
export function forSale(pieces: OutfitPiece[]): { ids: string[]; totalPence: number } {
  const listings = pieces.flatMap((piece) => (piece.kind === "listing" && piece.forSale ? [piece] : []));
  return { ids: listings.map((piece) => piece.id), totalPence: listings.reduce((sum, piece) => sum + (piece.pricePence ?? 0), 0) };
}
