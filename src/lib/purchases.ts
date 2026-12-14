import { formatArrival } from "@/lib/checkout";
import type { Database } from "@/lib/database.types";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type ShipmentRow = Database["public"]["Tables"]["shipments"]["Row"];

export type Purchase = Pick<OrderRow, "id" | "status" | "items_pence" | "arrives_on" | "pay_by" | "confirm_by" | "created_at"> & {
  seller: { display_name: string } | null;
  order_items: { title: string; listing: { front_photo_path: string | null } | null }[];
  shipment: Pick<ShipmentRow, "tracking"> | null;
};

export type PurchaseSection = "on_its_way" | "bought" | "not_going_ahead";

// Checkouts that were never paid for or never sent as requests aren't purchases.
const SHOWN = ["requested", "accepted", "declined", "lapsed", "placed", "cancelled"] as const;
const LOAD_ERROR = "We couldn't load your purchases. Check your connection and try again.";

/** O5: everything I've bought or asked to buy, newest first. */
export async function getPurchases(buyerId: string): Promise<Result<Purchase[]>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, status, items_pence, arrives_on, pay_by, confirm_by, created_at, seller:profiles!orders_seller_id_fkey (display_name), order_items (title, listing:listings (front_photo_path)), shipment:shipments (tracking)",
    )
    .eq("buyer_id", buyerId)
    .in("status", SHOWN)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Loading purchases failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

function stillOpen(deadline: string | null, now: Date): boolean {
  return deadline !== null && new Date(deadline) > now;
}

export function purchaseSection(purchase: Purchase, now: Date): PurchaseSection {
  switch (purchase.status) {
    case "placed":
      return purchase.shipment?.tracking === "delivered" ? "bought" : "on_its_way";
    case "requested":
      return stillOpen(purchase.confirm_by, now) ? "on_its_way" : "not_going_ahead";
    case "accepted":
      return stillOpen(purchase.pay_by, now) ? "on_its_way" : "not_going_ahead";
    default:
      return "not_going_ahead";
  }
}

/** The short label on each purchase: where it is, or what happened. */
export function purchaseStatus(purchase: Purchase, now: Date): string {
  if (purchaseSection(purchase, now) === "not_going_ahead") {
    return purchase.status === "cancelled" ? "Cancelled and refunded" : "Not going ahead";
  }
  if (purchase.status === "requested") {
    return "Request sent";
  }
  if (purchase.status === "accepted") {
    return "Ready to pay";
  }
  switch (purchase.shipment?.tracking) {
    case "collected":
      return "Collected";
    case "out_for_delivery":
      return "Out for delivery";
    case "failed":
      return "Delivery failed";
    case "delivered":
      return "Delivered";
    default:
      return `Arrives ${formatArrival(purchase.arrives_on)}`;
  }
}

/** "Pink taffeta shorts", or "Pink taffeta shorts and 2 more". */
export function purchaseTitle(purchase: Purchase): string {
  const [first, ...rest] = purchase.order_items;
  return rest.length === 0 ? (first?.title ?? "Order") : `${first?.title ?? "Order"} and ${rest.length} more`;
}
