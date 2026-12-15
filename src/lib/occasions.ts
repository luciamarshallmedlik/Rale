import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import { NO_FILTERS, PRICE_RANGES, type Result, searchShop, type ShopFilters, type SoldBy } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type OccasionRow = Database["public"]["Tables"]["occasions"]["Row"];
type OccasionChanges = Database["public"]["Tables"]["occasions"]["Update"];

/** `looksFor`: search terms Claude made from the name and `brief`, what I said I'm looking for. */
export type Occasion = { id: string; name: string; filters: ShopFilters; brief: string; looksFor: string[] };

const OCCASION_COLUMNS =
  "id, name, query, sold_by, sizes, min_price_pence, max_price_pence, colours, fabrics, brand_ids, conditions, delivery_speeds, brief, looks_for";
const SAVE_ERROR = "We couldn't save your occasion. Try again.";

export const MAX_NAME_LENGTH = 40;

function isSoldBy(value: string): value is SoldBy {
  return value === "everyone" || value === "individuals" || value === "brands";
}

function toOccasion(row: Omit<OccasionRow, "user_id" | "created_at">): Occasion {
  return {
    id: row.id,
    name: row.name,
    brief: row.brief,
    looksFor: row.looks_for,
    filters: {
      query: row.query,
      soldBy: isSoldBy(row.sold_by) ? row.sold_by : NO_FILTERS.soldBy,
      sizes: row.sizes,
      priceRange:
        PRICE_RANGES.find(
          (range) => (range.minPence ?? null) === row.min_price_pence && (range.maxPence ?? null) === row.max_price_pence,
        ) ?? null,
      colours: row.colours,
      fabrics: row.fabrics,
      brandIds: row.brand_ids,
      conditions: row.conditions,
      deliverySpeeds: row.delivery_speeds,
    },
  };
}

function toColumns(filters: ShopFilters): OccasionChanges {
  return {
    query: filters.query.trim(),
    sold_by: filters.soldBy,
    sizes: filters.sizes,
    min_price_pence: filters.priceRange?.minPence ?? null,
    max_price_pence: filters.priceRange?.maxPence ?? null,
    colours: filters.colours,
    fabrics: filters.fabrics,
    brand_ids: filters.brandIds,
    conditions: filters.conditions,
    delivery_speeds: filters.deliverySpeeds,
  };
}

function saveFailure(error: { code: string; message: string }, action: string): Result<never> {
  if (error.code === "23505") {
    return { ok: false, message: "You already have an occasion with that name." };
  }
  if (error.code === "54000") {
    return { ok: false, message: error.message };
  }
  console.error(`${action} failed`, error);
  return { ok: false, message: SAVE_ERROR };
}

export async function getOccasions(): Promise<Result<Occasion[]>> {
  const { data, error } = await supabase.from("occasions").select(OCCASION_COLUMNS).order("created_at");
  if (error) {
    console.error("Loading occasions failed", error);
    return { ok: false, message: "We couldn't load your occasions. Try again." };
  }
  return { ok: true, value: data.map(toOccasion) };
}

/** A new occasion starts from the filters given: D5 passes the ones from my Fitting. */
export async function createOccasion(name: string, filters: ShopFilters = NO_FILTERS, brief = ""): Promise<Result<Occasion>> {
  const { data, error } = await supabase
    .from("occasions")
    .insert({ name: name.trim(), brief: brief.trim(), ...toColumns(filters) })
    .select(OCCASION_COLUMNS)
    .single();
  if (error) {
    return saveFailure(error, "Creating occasion");
  }
  return { ok: true, value: toOccasion(data) };
}

async function updateOccasion(id: string, changes: OccasionChanges, action: string): Promise<Result<null>> {
  const { error } = await supabase.from("occasions").update(changes).eq("id", id);
  if (error) {
    return saveFailure(error, action);
  }
  return { ok: true, value: null };
}

export function renameOccasion(id: string, name: string): Promise<Result<null>> {
  return updateOccasion(id, { name: name.trim() }, "Renaming occasion");
}

export async function deleteOccasion(id: string): Promise<Result<null>> {
  const { error } = await supabase.from("occasions").delete().eq("id", id);
  if (error) {
    console.error("Removing occasion failed", error);
    return { ok: false, message: "We couldn't remove that occasion. Try again." };
  }
  return { ok: true, value: null };
}

export function saveOccasionFilters(id: string, filters: ShopFilters): Promise<Result<null>> {
  return updateOccasion(id, toColumns(filters), "Saving occasion filters");
}

/** D5: Claude turns the occasion's name and brief into search terms, saved on the occasion. Returns the terms. */
export async function planOccasion(occasionId: string, brief: string): Promise<Result<string[]>> {
  const { data, error } = await supabase.functions.invoke("plan-occasion", { body: { occasionId, brief: brief.trim() } });
  if (error) {
    return functionError(error, data, "Planning occasion", "We couldn't plan this occasion. Try again.");
  }
  const looksFor: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "looksFor") : null;
  if (!Array.isArray(looksFor) || !looksFor.every((term) => typeof term === "string")) {
    console.error("Planning occasion returned an unexpected answer", data);
    return { ok: false, message: "We couldn't plan this occasion. Try again." };
  }
  return { ok: true, value: looksFor };
}

export const PLAN_FAILED =
  "Your occasion is saved, but we couldn’t work out what to look for, so it shows everything in its filters. Change them in Filters.";

/** D5: makes an occasion, then has Claude plan its search. If only the planning fails, the occasion is still made. */
export async function createPlannedOccasion(
  name: string,
  filters: ShopFilters,
  brief: string,
): Promise<Result<{ occasion: Occasion; planError: string | null }>> {
  const created = await createOccasion(name, filters, brief);
  if (!created.ok) {
    return created;
  }
  const planned = await planOccasion(created.value.id, brief);
  return {
    ok: true,
    value: planned.ok
      ? { occasion: { ...created.value, looksFor: planned.value }, planError: null }
      : { occasion: created.value, planError: PLAN_FAILED },
  };
}

const COVER_PHOTOS = 3;

/** Home's occasion tiles: up to three photos of pieces each occasion matches right now, by occasion id. */
export async function getOccasionCovers(occasions: Occasion[]): Promise<Result<Record<string, string[]>>> {
  // Words saved to an occasion's feed guide its order, not what it holds.
  const results = await Promise.all(occasions.map((occasion) => searchShop({ ...occasion.filters, query: "" }, occasion.looksFor)));
  const covers: Record<string, string[]> = {};
  for (const [index, result] of results.entries()) {
    if (!result.ok) {
      return result;
    }
    covers[occasions[index].id] = result.value
      .flatMap((listing) => (listing.front_photo_path ? [listing.front_photo_path] : []))
      .slice(0, COVER_PHOTOS);
  }
  return { ok: true, value: covers };
}
