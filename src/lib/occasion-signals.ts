import type { Result } from "@/lib/listings";
import type { OccasionSignal, OccasionSignalKind } from "@/lib/occasion-taste";
import { supabase } from "@/lib/supabase";

/** What I've opened, saved and marked inside one occasion, for its own ranking. */
export async function getOccasionSignals(occasionId: string): Promise<Result<OccasionSignal[]>> {
  const { data, error } = await supabase
    .from("occasion_signals")
    .select("listing_id, signal, listing:listings(category, colours, fabric, brand_id)")
    .eq("occasion_id", occasionId);
  if (error) {
    console.error("Loading occasion signals failed", error);
    return { ok: false, message: "We couldn't load this occasion's picks. Try again." };
  }
  return {
    ok: true,
    value: data.flatMap((row) => (row.listing && isSignalKind(row.signal) ? [{ listingId: row.listing_id, signal: row.signal, listing: row.listing }] : [])),
  };
}

export async function addOccasionSignal(occasionId: string, listingId: string, signal: OccasionSignalKind): Promise<Result<null>> {
  const { error } = await supabase
    .from("occasion_signals")
    .upsert({ occasion_id: occasionId, listing_id: listingId, signal }, { onConflict: "occasion_id,listing_id,signal", ignoreDuplicates: true });
  if (error) {
    console.error("Saving occasion signal failed", error);
    return { ok: false, message: "We couldn't save that. Try again." };
  }
  return { ok: true, value: null };
}

function isSignalKind(value: string): value is OccasionSignalKind {
  return value === "opened" || value === "saved" || value === "more" || value === "less";
}
