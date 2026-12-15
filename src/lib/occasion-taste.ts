import { FABRICS, type ShopListing } from "@/lib/listings";

export type OccasionSignalKind = "opened" | "saved" | "more" | "less";
export type ListingFeatures = Pick<ShopListing, "category" | "colours" | "fabric" | "brand_id">;
/** Something I did with a piece inside one occasion, with what the piece is like. */
export type OccasionSignal = { listingId: string; signal: OccasionSignalKind; listing: ListingFeatures };

const WEIGHTS: Record<OccasionSignalKind, number> = { opened: 1, saved: 2, more: 3, less: -3 };
// Each word I added to the occasion's feed that a piece mentions counts like a More like this.
const WORD_WEIGHT = 3;

function mentions(listing: ShopListing, keyword: string): boolean {
  const text = [listing.title, listing.category ?? "", listing.fabric, ...listing.colours].join(" ").toLowerCase();
  return keyword.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

function featuresOf(listing: ListingFeatures): string[] {
  const fabric = listing.fabric.toLowerCase();
  return [
    ...(listing.category ? [`category:${listing.category.toLowerCase()}`] : []),
    ...listing.colours.map((colour) => `colour:${colour.toLowerCase()}`),
    ...FABRICS.filter((name) => fabric.includes(name.toLowerCase())).map((name) => `fabric:${name}`),
    ...(listing.brand_id === null ? [] : [`brand:${listing.brand_id}`]),
  ];
}

/**
 * D5: an occasion shows best match first, learned only from what I did inside it. Pieces I marked Not for this are
 * hidden, and their category, colours, fabric and brand count against others. Equal scores keep the Shop's order,
 * newest first. Words I added to the occasion's feed lift pieces that mention them; they never hide anything.
 */
export function rankForOccasion<T extends ShopListing>(listings: T[], signals: OccasionSignal[], keywords: string[] = []): T[] {
  const hidden = new Set(signals.filter((item) => item.signal === "less").map((item) => item.listingId));
  const taste = new Map<string, number>();
  for (const { signal, listing } of signals) {
    for (const feature of featuresOf(listing)) {
      taste.set(feature, (taste.get(feature) ?? 0) + WEIGHTS[signal]);
    }
  }
  return listings
    .filter((listing) => !hidden.has(listing.id))
    .map((listing, index) => ({
      listing,
      index,
      score:
        featuresOf(listing).reduce((sum, feature) => sum + (taste.get(feature) ?? 0), 0) +
        keywords.filter((keyword) => mentions(listing, keyword)).length * WORD_WEIGHT,
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ listing }) => listing);
}
