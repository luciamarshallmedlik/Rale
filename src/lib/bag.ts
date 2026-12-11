import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import type { Database } from "@/lib/database.types";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type BagRow = Database["public"]["Functions"]["get_bag"]["Returns"][number];

// The generated types call every column a function returns non-null; these three can be empty.
export type BagItem = Omit<BagRow, "price_pence" | "front_photo_path" | "seller_avatar_path"> & {
  price_pence: number | null;
  front_photo_path: string | null;
  seller_avatar_path: string | null;
};

export type BagGroup = {
  sellerId: string;
  sellerName: string;
  sellerAvatarPath: string | null;
  sellerIsBrand: boolean;
  items: BagItem[];
};

const LOAD_ERROR = "We couldn't load your bag. Check your connection and try again.";
const CHANGE_ERROR = "We couldn't update your bag. Try again.";

/** Pieces grouped by seller, in the order each seller first appears (newest piece first). */
export function groupBySeller(items: BagItem[]): BagGroup[] {
  const groups = new Map<string, BagGroup>();
  for (const item of items) {
    const group = groups.get(item.seller_id) ?? {
      sellerId: item.seller_id,
      sellerName: item.seller_display_name,
      sellerAvatarPath: item.seller_avatar_path,
      sellerIsBrand: item.seller_is_brand,
      items: [],
    };
    group.items.push(item);
    groups.set(item.seller_id, group);
  }
  return [...groups.values()];
}

export function availableItems(group: BagGroup): BagItem[] {
  return group.items.filter((item) => item.available);
}

export async function getBag(): Promise<Result<BagItem[]>> {
  const { data, error } = await supabase.rpc("get_bag");
  if (error) {
    console.error("Loading bag failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function isInBag(listingId: string): Promise<Result<boolean>> {
  const { count, error } = await supabase
    .from("bag_items")
    .select("listing_id", { count: "exact", head: true })
    .eq("listing_id", listingId);
  if (error) {
    console.error("Checking bag failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: (count ?? 0) > 0 };
}

export async function addToBag(listingId: string): Promise<Result<null>> {
  const { error } = await supabase.from("bag_items").insert({ listing_id: listingId });
  // Adding twice (two taps, two devices) already leaves it in the bag.
  if (error && error.code !== "23505") {
    if (error.code === "42501") {
      return { ok: false, message: "This piece can't be added to your bag. It may have just sold." };
    }
    if (error.code === "54000") {
      return { ok: false, message: error.message };
    }
    console.error("Adding to bag failed", error);
    return { ok: false, message: CHANGE_ERROR };
  }
  return { ok: true, value: null };
}

export async function removeFromBag(listingId: string): Promise<Result<null>> {
  const { error } = await supabase.from("bag_items").delete().eq("listing_id", listingId);
  if (error) {
    console.error("Removing from bag failed", error);
    return { ok: false, message: CHANGE_ERROR };
  }
  return { ok: true, value: null };
}

/** Moves a piece to Saved: saves it first, so a failure never loses it from both places. */
export async function saveForLater(userId: string, listingId: string): Promise<Result<null>> {
  const { error } = await supabase.from("saved_listings").insert({ user_id: userId, listing_id: listingId });
  if (error && error.code !== "23505") {
    console.error("Saving bag piece failed", error);
    return { ok: false, message: "We couldn't save that piece. Try again." };
  }
  return removeFromBag(listingId);
}

async function getBagCount(): Promise<number | null> {
  const { count, error } = await supabase.from("bag_items").select("listing_id", { count: "exact", head: true });
  if (error) {
    console.error("Counting bag failed", error);
    return null;
  }
  return count;
}

/** How many pieces are in my bag, refreshed whenever the screen comes into view. Hidden if it can't load. */
export function useBagCount(): number | null {
  const [count, setCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getBagCount().then((value) => {
        if (current) {
          setCount(value);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  return count;
}
