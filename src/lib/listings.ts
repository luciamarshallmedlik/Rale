import type { Database } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

type ListingRow = Database["public"]["Tables"]["listings"]["Row"];
export type DeliverySpeed = Database["public"]["Enums"]["delivery_speed"];
export type SoldBy = "everyone" | "individuals" | "brands";
export type Result<T> = { ok: true; value: T } | { ok: false; message: string };

/** What a photo tile needs. */
export type ListingSummary = Pick<
  ListingRow,
  "id" | "title" | "price_pence" | "size" | "delivery_speeds" | "front_photo_path" | "status"
> &
  Partial<Pick<ListingRow, "removed_at">>;

/** A Shop result, with what an occasion learns from: category, colours, fabric and brand. */
export type ShopListing = ListingSummary & Pick<ListingRow, "category" | "colours" | "fabric" | "brand_id">;

export type ListingDetail = Omit<ListingRow, "ai_status" | "ai_started_at"> & {
  brand: { name: string } | null;
  seller: { username: string; display_name: string; avatar_path: string | null; is_verified_brand: boolean; seller_kind: SellerKind | null } | null;
};

export type PriceRange = { label: string; minPence?: number; maxPence?: number };

export const PRICE_RANGES: PriceRange[] = [
  { label: "Under £20", maxPence: 1999 },
  { label: "£20 to £50", minPence: 2000, maxPence: 5000 },
  { label: "£50 to £100", minPence: 5001, maxPence: 10000 },
  { label: "£100+", minPence: 10001 },
];

export const DELIVERY_SPEEDS: { speed: DeliverySpeed; label: string }[] = [
  { speed: "same_day", label: "Same day" },
  { speed: "next_day", label: "Next day" },
  { speed: "standard", label: "Standard" },
];

export type ShopFilters = {
  query: string;
  soldBy: SoldBy;
  sizes: string[];
  priceRange: PriceRange | null;
  colours: string[];
  fabrics: string[];
  brandIds: number[];
  conditions: string[];
  deliverySpeeds: DeliverySpeed[];
};

/** D5: fabrics to filter by. A listing matches when its fabric mentions one, like "80% wool" for Wool. */
export const FABRICS = ["Cotton", "Linen", "Denim", "Wool", "Cashmere", "Silk", "Satin", "Leather", "Suede", "Velvet", "Lace", "Knit", "Jersey", "Polyester"];

export const NO_FILTERS: ShopFilters = {
  query: "",
  soldBy: "everyone",
  sizes: [],
  priceRange: null,
  colours: [],
  fabrics: [],
  brandIds: [],
  conditions: [],
  deliverySpeeds: [],
};

export type ShopOptions = {
  sizes: string[];
  colours: string[];
  conditions: string[];
  brands: { id: number; name: string }[];
};

export type PostagePrices = Partial<Record<DeliverySpeed, number>>;

const SUMMARY_COLUMNS = "id, title, price_pence, size, delivery_speeds, front_photo_path, status";
const PHOTO_BUCKET = "listing-photos";
const GENERIC_ERROR = "We couldn't load this. Check your connection and try again.";

const SHOP_COLUMNS = `${SUMMARY_COLUMNS}, category, colours, fabric, brand_id`;

/** `looksFor`: an occasion's search terms from D5; a piece must match one of them. */
// The Shop, its occasion covers and Inspiration often ask for the same search within moments of each other.
// One answer is shared for a few seconds, so each is fetched once; after that it's asked for again so new pieces show.
const SEARCH_REUSE_MS = 15_000;
const recentSearches = new Map<string, { at: number; result: Promise<Result<ShopListing[]>> }>();

export function searchShop(filters: ShopFilters, looksFor: string[] = []): Promise<Result<ShopListing[]>> {
  const key = JSON.stringify([filters, looksFor]);
  for (const [oldKey, old] of recentSearches) {
    if (Date.now() - old.at >= SEARCH_REUSE_MS) {
      recentSearches.delete(oldKey);
    }
  }
  const recent = recentSearches.get(key);
  if (recent && Date.now() - recent.at < SEARCH_REUSE_MS) {
    return recent.result;
  }
  const result = fetchShop(filters, looksFor).then((found) => {
    if (!found.ok) {
      recentSearches.delete(key);
    }
    return found;
  });
  recentSearches.set(key, { at: Date.now(), result });
  return result;
}

async function fetchShop(filters: ShopFilters, looksFor: string[]): Promise<Result<ShopListing[]>> {
  const { data, error } = await supabase
    .rpc("search_shop", {
      // Keywords are separated by commas; every word must match.
      p_query: filters.query.replace(/,/g, " ").replace(/\s+/g, " ").trim(),
      p_sold_by: filters.soldBy,
      p_sizes: filters.sizes,
      p_min_price_pence: filters.priceRange?.minPence,
      p_max_price_pence: filters.priceRange?.maxPence,
      p_colours: filters.colours,
      p_fabrics: filters.fabrics,
      p_brand_ids: filters.brandIds,
      p_conditions: filters.conditions,
      p_delivery_speeds: filters.deliverySpeeds,
      p_looks_for: looksFor,
    })
    .select(SHOP_COLUMNS);
  if (error) {
    console.error("Searching the Shop failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

/** P9: what someone has for sale now, newest first, for the For Sale tab on their page. */
export async function getListingsBy(sellerId: string): Promise<Result<ListingSummary[]>> {
  const { data, error } = await supabase
    .from("listings")
    .select(SUMMARY_COLUMNS)
    .eq("seller_id", sellerId)
    .eq("status", "live")
    .is("removed_at", null)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading someone's listings failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

export async function getListing(id: string): Promise<Result<ListingDetail | null>> {
  const { data, error } = await supabase
    .from("listings")
    .select("*, brand:brands(name), seller:profiles!listings_seller_id_fkey(username, display_name, avatar_path, is_verified_brand, seller_kind)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Loading listing failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

/** Other live listings in the same category that share a colour. */
export async function getMoreLikeThis(listing: ListingDetail): Promise<Result<ListingSummary[]>> {
  if (!listing.category) {
    return { ok: true, value: [] };
  }
  const { data, error } = await supabase
    .from("listings")
    .select(SUMMARY_COLUMNS)
    .eq("status", "live")
    .eq("category", listing.category)
    .overlaps("colours", listing.colours)
    .neq("id", listing.id)
    .order("published_at", { ascending: false })
    .limit(6);
  if (error) {
    console.error("Loading similar listings failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

export async function getShopOptions(): Promise<Result<ShopOptions>> {
  const [options, brands] = await Promise.all([
    supabase.from("listing_options").select("kind, value").order("position"),
    supabase.from("brands").select("id, name").eq("is_banned", false).order("name"),
  ]);
  if (options.error || brands.error) {
    console.error("Loading Shop filters failed", options.error ?? brands.error);
    return { ok: false, message: GENERIC_ERROR };
  }
  const valuesOf = (kind: string) => options.data.filter((option) => option.kind === kind).map((option) => option.value);
  return {
    ok: true,
    value: {
      sizes: valuesOf("size"),
      colours: valuesOf("colour"),
      conditions: valuesOf("condition"),
      brands: brands.data,
    },
  };
}

/** Fixed postage by speed. Same day is left out: CitySprint quotes it for each journey, shown at review. */
export async function getPostagePrices(): Promise<Result<PostagePrices>> {
  const { data, error } = await supabase.from("postage_prices").select("speed, price_pence");
  if (error) {
    console.error("Loading postage prices failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  const fixed = data.filter((row) => row.speed !== "same_day");
  return { ok: true, value: Object.fromEntries(fixed.map((row) => [row.speed, row.price_pence])) };
}

export function photoUrl(path: string): string {
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** £8 for whole pounds, £8.50 otherwise. */
export function formatPrice(pence: number): string {
  const pounds = pence / 100;
  return `£${Number.isInteger(pounds) ? pounds : pounds.toFixed(2)}`;
}

export function deliveryLabel(speed: DeliverySpeed): string {
  return DELIVERY_SPEEDS.find((option) => option.speed === speed)?.label ?? speed;
}

/** The fastest speed worth showing on a tile; standard delivery goes without saying. */
export function fastestDelivery(speeds: DeliverySpeed[]): string | null {
  const fastest = DELIVERY_SPEEDS.find((option) => option.speed !== "standard" && speeds.includes(option.speed));
  return fastest?.label ?? null;
}

/** How many kinds of filter are set in the Filters panel. Search and delivery speed have their own controls. */
export function activeFilterCount(filters: ShopFilters): number {
  return [
    filters.soldBy !== "everyone",
    filters.priceRange !== null,
    ...[filters.sizes, filters.colours, filters.fabrics, filters.brandIds, filters.conditions].map((list) => list.length > 0),
  ].filter(Boolean).length;
}

type SellerKind = Database["public"]["Enums"]["seller_kind"];

/** S7: business sellers, and verified brands (always businesses), give buyers 14 days to return for a change of mind. */
export function isBusinessSeller(seller: { is_verified_brand: boolean; seller_kind: SellerKind | null }): boolean {
  return seller.is_verified_brand || seller.seller_kind === "business";
}
