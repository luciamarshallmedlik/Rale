import type { Database } from "@/lib/database.types";
import type { DeliverySpeed, Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** A draft, or a listing for sale or paused, as its seller sees it while editing it. */
export type Draft = {
  id: string;
  status: Database["public"]["Enums"]["listing_status"];
  ai_status: string | null;
  title: string;
  brand_id: number | null;
  category: string | null;
  size: string | null;
  colours: string[];
  fabric: string;
  condition: string | null;
  description: string;
  price_pence: number | null;
  delivery_speeds: DeliverySpeed[];
  front_photo_path: string | null;
  back_photo_path: string | null;
  no_change_of_mind_return: boolean;
  brand_tag: string | null;
  brand: { name: string; is_banned: boolean } | null;
};

export type DraftChanges = Omit<Draft, "id" | "status" | "ai_status" | "front_photo_path" | "back_photo_path" | "brand" | "no_change_of_mind_return" | "brand_tag">;

export type Brand = { id: number; name: string; is_banned: boolean };

export type DraftOptions = {
  categories: string[];
  sizes: string[];
  colours: string[];
  conditions: string[];
  brands: Brand[];
};

const DRAFT_COLUMNS =
  "id, status, ai_status, title, brand_id, category, size, colours, fabric, condition, description, price_pence, delivery_speeds, front_photo_path, back_photo_path, no_change_of_mind_return, brand_tag, brand:brands(name, is_banned)";
const LOAD_ERROR = "We couldn't load your drafts. Check your connection and try again.";
const SAVE_ERROR = "We couldn't save that. Check your connection and try again.";

// Errors raised by the listing functions carry messages written for users.
const USER_ERROR_CODES = new Set(["22023", "P0002", "42501", "28000"]);

export const MAX_COLOURS = 3;

/** Every field the seller must fill in before a draft can go live, in the order they appear. */
export function missingFields(draft: DraftChanges): string[] {
  const missing: [string, boolean][] = [
    ["Title", draft.title.trim() === ""],
    ["Brand", draft.brand_id === null],
    ["Category", draft.category === null],
    ["Size", draft.size === null],
    ["Condition", draft.condition === null],
    ["Price", draft.price_pence === null],
    ["Delivery", draft.delivery_speeds.length === 0],
  ];
  return missing.filter(([, isMissing]) => isMissing).map(([name]) => name);
}

/** Turns "12" or "£12.50" into pence. Null unless it's whole pounds and pence from £1 to £10,000. */
export function parsePrice(text: string): number | null {
  const match = /^£?\s*(\d{1,5})(?:\.(\d{2}))?$/.exec(text.trim());
  if (!match) {
    return null;
  }
  const pence = Number(match[1]) * 100 + Number(match[2] ?? 0);
  return pence >= 100 && pence <= 1_000_000 ? pence : null;
}

/** 1250 → "12.50", 1200 → "12", for the price field. */
export function priceInput(pence: number | null): string {
  if (pence === null) {
    return "";
  }
  return pence % 100 === 0 ? String(pence / 100) : (pence / 100).toFixed(2);
}

export async function getDrafts(userId: string): Promise<Result<Draft[]>> {
  const { data, error } = await supabase
    .from("listings")
    .select(DRAFT_COLUMNS)
    .eq("seller_id", userId)
    .eq("status", "draft")
    .order("created_at");
  if (error) {
    console.error("Loading drafts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** A draft or a listing that can still be changed: not sold or deleted. */
export async function getListingToEdit(id: string): Promise<Result<Draft | null>> {
  const { data, error } = await supabase
    .from("listings")
    .select(DRAFT_COLUMNS)
    .eq("id", id)
    .in("status", ["draft", "live", "unavailable"])
    .maybeSingle();
  if (error) {
    console.error("Loading listing to edit failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function getDraftOptions(): Promise<Result<DraftOptions>> {
  const [options, brands] = await Promise.all([
    supabase.from("listing_options").select("kind, value").order("position"),
    supabase.from("brands").select("id, name, is_banned").order("name"),
  ]);
  if (options.error || brands.error) {
    console.error("Loading listing options failed", options.error ?? brands.error);
    return { ok: false, message: LOAD_ERROR };
  }
  const valuesOf = (kind: string) => options.data.filter((option) => option.kind === kind).map((option) => option.value);
  return {
    ok: true,
    value: {
      categories: valuesOf("category"),
      sizes: valuesOf("size"),
      colours: valuesOf("colour"),
      conditions: valuesOf("condition"),
      brands: brands.data,
    },
  };
}

/** Shows the database's own message when it's written for users, otherwise a general one. */
export function failure(action: string, error: { code: string; message: string }): Result<never> {
  if (USER_ERROR_CODES.has(error.code)) {
    return { ok: false, message: error.message };
  }
  console.error(`${action} failed`, error);
  return { ok: false, message: SAVE_ERROR };
}

/** Saves a draft or a listing. Empty fields are left out, so the database stores them as empty (null). */
export async function saveListing(id: string, changes: DraftChanges): Promise<Result<null>> {
  const { error } = await supabase.rpc("save_listing", {
    p_listing_id: id,
    p_title: changes.title,
    p_brand_id: changes.brand_id ?? undefined,
    p_category: changes.category ?? undefined,
    p_size: changes.size ?? undefined,
    p_colours: changes.colours,
    p_fabric: changes.fabric,
    p_condition: changes.condition ?? undefined,
    p_description: changes.description,
    p_price_pence: changes.price_pence ?? undefined,
    p_delivery_speeds: changes.delivery_speeds,
  });
  return error ? failure("Saving listing", error) : { ok: true, value: null };
}

export async function confirmDraft(id: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("confirm_draft", { p_listing_id: id });
  return error ? failure("Confirming draft", error) : { ok: true, value: null };
}

export async function deleteListing(id: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("delete_listing", { p_listing_id: id });
  return error ? failure("Deleting listing", error) : { ok: true, value: null };
}

/** Pauses a listing so buyers stop seeing it, or puts it back on sale. */
export async function setListingAvailable(id: string, available: boolean): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_listing_available", { p_listing_id: id, p_available: available });
  return error ? failure("Changing listing availability", error) : { ok: true, value: null };
}
