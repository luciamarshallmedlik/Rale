import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import type { Database } from "@/lib/database.types";
import { deliveryLabel, formatPrice, type Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type ShipmentRow = Database["public"]["Tables"]["shipments"]["Row"];

type SoldPiece = Pick<OrderItemRow, "title" | "price_pence"> & { listing: { front_photo_path: string | null } | null };

export type Notification = Pick<NotificationRow, "id" | "kind" | "created_at" | "read_at"> & {
  order: (Pick<OrderRow, "id" | "items_pence" | "confirm_by"> & { order_items: SoldPiece[] }) | null;
};

export type Sale = Pick<
  OrderRow,
  "id" | "order_number" | "status" | "items_pence" | "delivery_speed" | "delivery_town" | "delivery_postcode" | "arrives_on" | "confirm_by"
> & {
  order_items: Pick<OrderItemRow, "listing_id" | "title" | "price_pence">[];
  shipment: Pick<ShipmentRow, "method" | "collection_starts_at" | "drop_off_by" | "courier_reference"> | null;
};

const LOAD_ERROR = "We couldn't load your inbox. Check your connection and try again.";

export async function getNotifications(): Promise<Result<Notification[]>> {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, kind, created_at, read_at, order:orders (id, items_pence, confirm_by, order_items (title, price_pence, listing:listings (front_photo_path)))",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Loading notifications failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Marks everything in my inbox as read. Failing only means the count stays, so it's logged, not shown. */
export async function markNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) {
    console.error("Marking notifications read failed", error);
  }
}

async function getUnreadCount(): Promise<number | null> {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) {
    console.error("Counting notifications failed", error);
    return null;
  }
  return count;
}

/** How many notifications I haven't seen, refreshed whenever the screen comes into view. */
export function useUnreadCount(): number | null {
  const [count, setCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getUnreadCount().then((value) => {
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

export async function getSale(orderId: string): Promise<Result<Sale | null>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, items_pence, delivery_speed, delivery_town, delivery_postcode, arrives_on, confirm_by, order_items (listing_id, title, price_pence), shipment:shipments (method, collection_starts_at, drop_off_by, courier_reference)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Loading sale failed", error);
    return { ok: false, message: "We couldn't load this sale. Check your connection and try again." };
  }
  return { ok: true, value: data };
}

/** "You sold Pink taffeta shorts and 1 more piece for £30. Confirm by 3:45pm on Friday 11 December." */
export function saleMessage(order: NonNullable<Notification["order"]>): string {
  const [first, ...rest] = order.order_items;
  const more = rest.length === 0 ? "" : ` and ${rest.length} more ${rest.length === 1 ? "piece" : "pieces"}`;
  const deadline = order.confirm_by ? ` Confirm by ${formatDeadline(order.confirm_by)}.` : "";
  return `You sold ${first?.title ?? "a piece"}${more} for ${formatPrice(order.items_pence)}.${deadline}`;
}

/** "3:45pm on Friday 11 December", in London time. */
export function formatDeadline(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const minutes = part("minute") === "00" ? "" : `:${part("minute")}`;
  return `${part("hour")}${minutes}${part("dayPeriod").toLowerCase()} on ${part("weekday")} ${part("day")} ${part("month")}`;
}

/** "now", "5m", "3h", "2d": how long ago, as the prototype's inbox shows it. */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) {
    return "now";
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  if (minutes < 60 * 24) {
    return `${Math.floor(minutes / 60)}h`;
  }
  return `${Math.floor(minutes / (60 * 24))}d`;
}

export function saleDelivery(sale: Sale): string {
  return `${deliveryLabel(sale.delivery_speed)} to ${sale.delivery_town}, ${sale.delivery_postcode}`;
}
