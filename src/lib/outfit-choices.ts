import { photoUrl, type Result } from "@/lib/listings";
import type { OutfitPiece } from "@/lib/outfits";
import { getSavedListings } from "@/lib/saved";
import { getWardrobePieces } from "@/lib/wardrobe";

export type OutfitChoices = { mine: OutfitPiece[]; shop: OutfitPiece[] };

/** W9: what can go in an outfit: my saved pieces that aren't archived, and pieces I've saved in Shop that are still for sale. */
export async function getOutfitChoices(userId: string): Promise<Result<OutfitChoices>> {
  const [pieces, saved] = await Promise.all([getWardrobePieces(userId), getSavedListings(userId)]);
  if (!pieces.ok) {
    return pieces;
  }
  if (!saved.ok) {
    return saved;
  }
  return {
    ok: true,
    value: {
      mine: pieces.value
        .filter((item) => item.status === "saved" && !item.archived)
        .map((item) => ({ kind: "mine", id: item.id, name: item.category ?? "Your piece", photoUrl: item.frontPhotoUrl })),
      shop: saved.value
        .filter((item) => item.status === "live")
        .map((item) => ({
          kind: "listing",
          id: item.id,
          name: item.title,
          photoUrl: item.front_photo_path ? photoUrl(item.front_photo_path) : null,
          pricePence: item.price_pence,
          forSale: true,
        })),
    },
  };
}
