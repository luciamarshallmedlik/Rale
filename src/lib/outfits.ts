import { functionError } from "@/lib/function-error";
import { photoUrl, type Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";
import { signedPhotoUrls } from "@/lib/wardrobe";

/** W9: a piece in an outfit: one of mine, or a listing (for sale, or no longer). */
export type OutfitPiece =
  | { kind: "mine"; id: string; name: string; photoUrl: string | null }
  | { kind: "listing"; id: string; name: string; photoUrl: string | null; pricePence: number | null; forSale: boolean };

export type Outfit = { id: string; occasionId: string | null; isPublic: boolean; pieces: OutfitPiece[] };

export const MAX_ADDED = 3;
const LOAD_ERROR = "We couldn't load your outfits. Check your connection and try again.";

/** Someone's outfits: all of mine, or only the ones another creator has shared. */
export async function getOutfits(ownerId: string): Promise<Result<Outfit[]>> {
  const { data, error } = await supabase
    .from("outfits")
    .select(
      "id, occasion_id, is_public, items:outfit_items(position, piece:wardrobe_pieces(id, category, front_photo_path), listing:listings(id, title, price_pence, status, front_photo_path))",
    )
    .eq("owner_id", ownerId)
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
      occasionId: outfit.occasion_id,
      isPublic: outfit.is_public,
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

/** Shares an outfit on my creator page, which makes its pieces from my wardrobe public too, or stops sharing it. */
export async function setOutfitPublic(id: string, shared: boolean): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_outfit_public", { p_outfit_id: id, p_public: shared });
  if (error) {
    console.error("Sharing an outfit failed", error);
    return { ok: false, message: "We couldn't change who can see that outfit. Try again." };
  }
  return { ok: true, value: null };
}

/** Saves an outfit, in an occasion of mine if one is given. */
export async function saveOutfit(wardrobePieceIds: string[], listingIds: string[], occasionId: string | null = null): Promise<Result<null>> {
  const { error } = await supabase.rpc("save_outfit", {
    p_wardrobe_piece_ids: wardrobePieceIds,
    p_listing_ids: listingIds,
    ...(occasionId ? { p_occasion_id: occasionId } : {}),
  });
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

/** W9: an outfit the AI put together from my own pieces, with a weekday title like "Monday". */
export type OutfitSuggestion = { id: string; title: string; description: string; pieces: OutfitPiece[] };

/** My suggested outfits, leaving out pieces I've since removed, and any suggestion with fewer than 2 pieces left. */
export async function getOutfitSuggestions(): Promise<Result<OutfitSuggestion[]>> {
  const { data, error } = await supabase.from("outfit_suggestions").select("id, title, description, wardrobe_piece_ids").order("position");
  if (error) {
    console.error("Loading outfit suggestions failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  const ids = [...new Set(data.flatMap((suggestion) => suggestion.wardrobe_piece_ids))];
  if (ids.length === 0) {
    return { ok: true, value: [] };
  }
  const pieces = await supabase.from("wardrobe_pieces").select("id, category, front_photo_path").in("id", ids).eq("status", "saved").is("archived_at", null);
  if (pieces.error) {
    console.error("Loading suggested outfit pieces failed", pieces.error);
    return { ok: false, message: LOAD_ERROR };
  }
  const urls = await signedPhotoUrls(pieces.data.map((piece) => piece.front_photo_path));
  const byId = new Map(
    pieces.data.map((piece, index): [string, OutfitPiece] => [piece.id, { kind: "mine", id: piece.id, name: piece.category ?? "Your piece", photoUrl: urls[index] ?? null }]),
  );
  return {
    ok: true,
    value: data.flatMap((suggestion) => {
      const found = suggestion.wardrobe_piece_ids.flatMap((id) => byId.get(id) ?? []);
      return found.length < 2 ? [] : [{ id: suggestion.id, title: suggestion.title, description: suggestion.description, pieces: found }];
    }),
  };
}

/** Asks the server for new suggestions if mine are over a week old. Resolves to how many new ones there are. */
export async function suggestOutfits(): Promise<Result<number>> {
  const { data, error } = await supabase.functions.invoke("suggest-outfits", { body: {} });
  if (error || typeof data?.suggested !== "number") {
    return functionError(error, data, "Suggesting outfits", "We couldn't suggest outfits. Try again.");
  }
  return { ok: true, value: data.suggested };
}

/** Saves a suggestion as one of my outfits, then removes the suggestion. */
export async function keepSuggestion(suggestion: OutfitSuggestion): Promise<Result<null>> {
  const saved = await saveOutfit(
    suggestion.pieces.map((piece) => piece.id),
    [],
  );
  if (!saved.ok) {
    return saved;
  }
  const { error } = await supabase.from("outfit_suggestions").delete().eq("id", suggestion.id);
  if (error) {
    console.error("Removing a kept outfit suggestion failed", error);
  }
  return { ok: true, value: null };
}
