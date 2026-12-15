import { type Result, searchShop, type ShopFilters, type ShopListing } from "@/lib/listings";

/**
 * D3: when my search finds nothing, the closest pieces: those matching any of its words (without a plural s), else
 * everything else my filters and occasion allow.
 */
export async function searchClosest(filters: ShopFilters, search: string, looksFor: string[]): Promise<Result<ShopListing[]>> {
  const words = search
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => /^[a-z]{3,40}$/.test(word))
    .map((word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word))
    .slice(0, 12);
  if (words.length > 0) {
    const anyWord = await searchShop({ ...filters, query: "" }, words);
    if (!anyWord.ok || anyWord.value.length > 0) {
      return anyWord;
    }
  }
  return searchShop({ ...filters, query: "" }, looksFor);
}
