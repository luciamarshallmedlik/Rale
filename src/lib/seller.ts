import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { ListingSummary, Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type SellerSettings = Pick<
  Database["public"]["Tables"]["seller_settings"]["Row"],
  "default_delivery_speeds" | "collection_address" | "collection_town" | "collection_postcode" | "collection_in_london"
> & { can_offer_same_day: boolean };

export type CollectionAddress = { address: string; town: string; postcode: string };

/** Sellers without settings yet: no address, and next day and standard pre-chosen. */
export const NEW_SELLER_SETTINGS: SellerSettings = {
  default_delivery_speeds: ["next_day", "standard"],
  collection_address: null,
  collection_town: null,
  collection_postcode: null,
  collection_in_london: false,
  can_offer_same_day: false,
};

const SETTINGS_COLUMNS = "default_delivery_speeds, collection_address, collection_town, collection_postcode, collection_in_london";
const LISTINGS_COLUMNS = "id, title, price_pence, size, delivery_speeds, front_photo_path, status, removed_at";
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** "e83pn" → "E8 3PN", the way the server stores postcodes. */
export function formatPostcode(postcode: string): string {
  const compact = postcode.replace(/\s/g, "").toUpperCase();
  return compact.length > 3 ? `${compact.slice(0, -3)} ${compact.slice(-3)}` : compact;
}

export async function getSellerSettings(userId: string): Promise<Result<SellerSettings>> {
  const [settings, profile] = await Promise.all([
    supabase.from("seller_settings").select(SETTINGS_COLUMNS).eq("seller_id", userId).maybeSingle(),
    supabase.from("profiles").select("is_verified_seller, is_verified_brand").eq("id", userId).single(),
  ]);
  if (settings.error || profile.error) {
    console.error("Loading seller settings failed", settings.error ?? profile.error);
    return { ok: false, message: LOAD_ERROR };
  }
  // Same day is only for verified sellers and brands. The server enforces this; the app just explains it.
  const canOfferSameDay = profile.data.is_verified_seller || profile.data.is_verified_brand;
  return { ok: true, value: { ...(settings.data ?? NEW_SELLER_SETTINGS), can_offer_same_day: canOfferSameDay } };
}

/** Saves the address couriers collect from. The result says whether it's in London, which same day needs. */
export async function setCollectionAddress({ address, town, postcode }: CollectionAddress): Promise<Result<boolean>> {
  const { data, error } = await supabase.rpc("set_collection_address", {
    p_address: address,
    p_town: town,
    p_postcode: postcode,
  });
  return error ? failure("Saving collection address", error) : { ok: true, value: data };
}

/** The seller's listings for sale, paused or sold, newest first. Drafts are on their own screen. */
export async function getMyListings(userId: string): Promise<Result<ListingSummary[]>> {
  const { data, error } = await supabase
    .from("listings")
    .select(LISTINGS_COLUMNS)
    .eq("seller_id", userId)
    .in("status", ["live", "unavailable", "sold"])
    .order("published_at", { ascending: false });
  if (error) {
    console.error("Loading my listings failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export type SellerKind = Database["public"]["Enums"]["seller_kind"];

/** S7: the seller says once whether they sell as an individual or a business. */
export async function setSellerKind(kind: SellerKind): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_seller_kind", { p_kind: kind });
  return error ? failure("Saving how you sell", error) : { ok: true, value: null };
}

/** R1: marks a piece the law excludes from change of mind returns, such as pierced earrings. */
export async function setChangeOfMindExempt(listingId: string, exempt: boolean): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_change_of_mind_exempt", { p_listing_id: listingId, p_exempt: exempt });
  return error ? failure("Saving the returns setting", error) : { ok: true, value: null };
}

export const BRAND_TAGS = [
  { value: "archive", label: "Archive" },
  { value: "sample", label: "Sample" },
  { value: "unworn_return", label: "Unworn return" },
] as const;

export function brandTagLabel(tag: string | null): string | null {
  return BRAND_TAGS.find((option) => option.value === tag)?.label ?? null;
}

/** S7: only verified brands can tag a listing Archive, Sample or Unworn return. */
export async function setBrandTag(listingId: string, tag: string | null): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_brand_tag", { p_listing_id: listingId, p_tag: tag ?? undefined });
  return error ? failure("Saving the brand tag", error) : { ok: true, value: null };
}

/** S8: how many times each of my listings was viewed, by listing id. Listings nobody has viewed are left out. */
export async function getMyListingViews(): Promise<Result<Map<string, number>>> {
  const { data, error } = await supabase.rpc("my_listing_views");
  if (error) {
    console.error("Loading listing views failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: new Map(data.map((row) => [row.listing_id, row.views])) };
}

/** Counts a view of someone else's listing for its seller's dashboard. A failure only loses one view. */
export async function recordListingView(listingId: string): Promise<void> {
  const { error } = await supabase.rpc("record_listing_view", { p_listing_id: listingId });
  if (error) {
    console.error("Recording a listing view failed", error);
  }
}

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
export type MySale = Pick<OrderRow, "id" | "placed_at" | "items_pence"> & {
  order_items: { title: string; listing: { front_photo_path: string | null } | null }[];
  shipment: Pick<Database["public"]["Tables"]["shipments"]["Row"], "tracking"> | null;
};

/** S8: my latest sales for the Sell tab, newest first. */
export async function getMySales(sellerId: string): Promise<Result<MySale[]>> {
  const { data, error } = await supabase
    .from("orders")
    .select("id, placed_at, items_pence, order_items (title, listing:listings (front_photo_path)), shipment:shipments (tracking)")
    .eq("seller_id", sellerId)
    .eq("status", "placed")
    .order("placed_at", { ascending: false })
    .limit(20);
  if (error) {
    console.error("Loading my sales failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Where a sale has got to, in the prototype's words. */
export function saleStage(sale: MySale): string {
  switch (sale.shipment?.tracking) {
    case "collected":
    case "out_for_delivery":
      return "Shipped";
    case "delivered":
      return "Delivered";
    case "failed":
      return "Delivery problem";
    default:
      return "To post";
  }
}

/** A category people across RALE are saving and buying. `changePercent` is null when it's new in the last 14 days. */
export type InDemand = { category: string; changePercent: number | null; lowPence: number | null; highPence: number | null; photoPath: string | null };

/** S8: the Sell tab's "In demand now", from totals across RALE. */
export async function getInDemandNow(): Promise<Result<InDemand[]>> {
  const { data, error } = await supabase.rpc("in_demand_now");
  if (error) {
    console.error("Loading what's in demand failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: data.map((row) => ({
      category: row.category,
      changePercent: row.change_percent,
      lowPence: row.low_pence,
      highPence: row.high_pence,
      photoPath: row.photo_path,
    })),
  };
}
