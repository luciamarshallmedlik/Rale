import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type ReturnRow = Database["public"]["Tables"]["change_of_mind_returns"]["Row"];
type ReturnShipmentRow = Database["public"]["Tables"]["return_shipments"]["Row"];

export type ReturnDetails = Pick<OrderRow, "id" | "order_number" | "buyer_id" | "seller_id" | "postage_pence" | "from_business"> & {
  shipment: { delivered_at: string | null } | null;
  dispute: { status: Database["public"]["Enums"]["dispute_status"] } | null;
  order_items: { listing_id: string; title: string; price_pence: number; listing: { no_change_of_mind_return: boolean } | null }[];
  change_of_mind_return: Pick<
    ReturnRow,
    "listing_ids" | "items_pence" | "postage_refund_pence" | "return_postage_pence" | "refund_pence" | "status"
  > | null;
  return_shipment: Pick<ReturnShipmentRow, "collection_starts_at" | "tracking"> | null;
};

const COOLING_OFF_DAYS = 14;

/** True while a delivered order from a business seller is inside its 14 days for a change of mind return. */
export function canReturnForChangeOfMind(fromBusiness: boolean, deliveredAt: string | null, now: Date): boolean {
  return fromBusiness && deliveredAt !== null && now.getTime() - new Date(deliveredAt).getTime() <= COOLING_OFF_DAYS * 24 * 60 * 60 * 1000;
}

/** What the buyer gets back for returning these pieces: their prices, the original postage if everything goes
 * back, less the return postage. The server works it out the same way. */
export function changeOfMindRefund(
  chosenPence: number,
  returnsEverything: boolean,
  postagePence: number,
  returnPostagePence: number,
): number {
  return chosenPence + (returnsEverything ? postagePence : 0) - returnPostagePence;
}

export async function getReturnDetails(orderId: string): Promise<Result<ReturnDetails | null>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, buyer_id, seller_id, postage_pence, from_business, shipment:shipments (delivered_at), dispute:disputes (status), order_items (listing_id, title, price_pence, listing:listings (no_change_of_mind_return)), change_of_mind_return:change_of_mind_returns (listing_ids, items_pence, postage_refund_pence, return_postage_pence, refund_pence, status), return_shipment:return_shipments (collection_starts_at, tracking)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Loading return failed", error);
    return { ok: false, message: "We couldn't load this return. Check your connection and try again." };
  }
  return { ok: true, value: data };
}

export async function requestChangeOfMindReturn(orderId: string, listingIds: string[]): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("disputes", {
    body: { action: "request_return", order_id: orderId, listing_ids: listingIds },
  });
  if (error) {
    return functionError(error, data, "Requesting return", "Returns aren't working right now. Try again.");
  }
  return { ok: true, value: null };
}
