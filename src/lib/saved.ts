import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import type { ListingSummary, Result } from "@/lib/listings";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

const SAVE_ERROR = "We couldn't update your saved pieces. Try again.";

/** Saved listings, newest save first. Listings that are no longer visible drop out. */
export async function getSavedListings(userId: string): Promise<Result<ListingSummary[]>> {
  const { data, error } = await supabase
    .from("saved_listings")
    .select("listing:listings(id, title, price_pence, size, delivery_speeds, front_photo_path, status)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading saved listings failed", error);
    return { ok: false, message: "We couldn't load your saved pieces. Try again." };
  }
  return { ok: true, value: data.flatMap((row) => (row.listing ? [row.listing] : [])) };
}

async function getSavedIds(userId: string): Promise<Result<Set<string>>> {
  const { data, error } = await supabase.from("saved_listings").select("listing_id").eq("user_id", userId);
  if (error) {
    console.error("Loading saved ids failed", error);
    return { ok: false, message: SAVE_ERROR };
  }
  return { ok: true, value: new Set(data.map((row) => row.listing_id)) };
}

async function setSaved(userId: string, listingId: string, saved: boolean): Promise<Result<null>> {
  const { error } = saved
    ? await supabase.from("saved_listings").insert({ user_id: userId, listing_id: listingId })
    : await supabase.from("saved_listings").delete().eq("user_id", userId).eq("listing_id", listingId);
  // Saving twice (two taps, two devices) already leaves it saved.
  if (error && error.code !== "23505") {
    console.error("Updating saved listing failed", error);
    return { ok: false, message: SAVE_ERROR };
  }
  return { ok: true, value: null };
}

/** Which listings I've saved, refreshed whenever the screen comes into view, with a toggle that updates at once. */
export function useSavedIds() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      getSavedIds(userId).then((result) => {
        if (!current) {
          return;
        }
        if (result.ok) {
          setSavedIds(result.value);
        } else {
          setError(result.message);
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  async function toggleSave(listingId: string) {
    if (!userId) {
      return;
    }
    const nowSaved = !savedIds.has(listingId);
    const update = (saved: boolean) =>
      setSavedIds((previous) => {
        const next = new Set(previous);
        if (saved) {
          next.add(listingId);
        } else {
          next.delete(listingId);
        }
        return next;
      });

    setError(null);
    update(nowSaved);
    const result = await setSaved(userId, listingId, nowSaved);
    if (!result.ok) {
      update(!nowSaved);
      setError(result.message);
    }
  }

  return { savedIds, toggleSave, error };
}
