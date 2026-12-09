import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { ListingSummary, Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type SellerSettings = Pick<
  Database["public"]["Tables"]["seller_settings"]["Row"],
  "default_delivery_speeds" | "collection_address" | "collection_town" | "collection_postcode" | "collection_in_london"
>;

export type CollectionAddress = { address: string; town: string; postcode: string };

/** Sellers without settings yet: no address, and next day and standard pre-chosen. */
export const NEW_SELLER_SETTINGS: SellerSettings = {
  default_delivery_speeds: ["next_day", "standard"],
  collection_address: null,
  collection_town: null,
  collection_postcode: null,
  collection_in_london: false,
};

const SETTINGS_COLUMNS = "default_delivery_speeds, collection_address, collection_town, collection_postcode, collection_in_london";
const LISTINGS_COLUMNS = "id, title, price_pence, size, delivery_speeds, front_photo_path, status";
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** "e83pn" → "E8 3PN", the way the server stores postcodes. */
export function formatPostcode(postcode: string): string {
  const compact = postcode.replace(/\s/g, "").toUpperCase();
  return compact.length > 3 ? `${compact.slice(0, -3)} ${compact.slice(-3)}` : compact;
}

export async function getSellerSettings(userId: string): Promise<Result<SellerSettings>> {
  const { data, error } = await supabase.from("seller_settings").select(SETTINGS_COLUMNS).eq("seller_id", userId).maybeSingle();
  if (error) {
    console.error("Loading seller settings failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data ?? NEW_SELLER_SETTINGS };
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
