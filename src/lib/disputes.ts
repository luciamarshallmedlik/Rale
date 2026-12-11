import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import { formatPrice, type Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
type ReturnShipmentRow = Database["public"]["Tables"]["return_shipments"]["Row"];
type TrackingStage = Database["public"]["Enums"]["tracking_stage"];

export type DisputeReason = Database["public"]["Enums"]["dispute_reason"];
export type DisputeStatus = Database["public"]["Enums"]["dispute_status"];
export type Dispute = Pick<
  DisputeRow,
  | "order_id"
  | "buyer_id"
  | "seller_id"
  | "reason"
  | "description"
  | "photo_paths"
  | "status"
  | "respond_by"
  | "seller_missed"
  | "partial_refund_pence"
  | "seller_reply"
  | "seller_photo_paths"
  | "return_due_at"
  | "decision"
  | "decision_reason"
> & { return_shipment: ReturnShipment | null };
export type DisputeAction =
  | { action: "accept_return" | "accept_partial" | "escalate" | "withdraw" }
  | { action: "partial_refund"; amount_pence: number }
  | { action: "reply"; reply: string; photo_paths: string[] };

export const DISPUTE_REASONS: { value: DisputeReason; label: string }[] = [
  { value: "wrong_item", label: "Wrong item" },
  { value: "wrong_size", label: "Wrong size" },
  { value: "undisclosed_damage", label: "Damage not shown" },
  { value: "not_authentic", label: "Not authentic" },
  { value: "didnt_arrive", label: "Didn't arrive" },
  { value: "other", label: "Something else" },
];

const BUCKET = "dispute-photos";
const PHOTO_WIDTH = 1600;
const DISPUTE_ERROR = "Disputes aren't working right now. Try again.";

export function reasonLabel(reason: DisputeReason): string {
  return DISPUTE_REASONS.find((option) => option.value === reason)?.label ?? "Something else";
}

const RETURN_BOOKING_DAYS = 10;

/** When the buyer has to book the return courier by: 10 days after the return was agreed. */
export function bookReturnBy(returnDueAt: string): string {
  return new Date(new Date(returnDueAt).getTime() + RETURN_BOOKING_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** True while a delivered order is still inside the 2 day window for reporting a problem. */
export function canOpenDispute(deliveredAt: string | null, now: Date): boolean {
  return deliveredAt !== null && now.getTime() - new Date(deliveredAt).getTime() <= 48 * 60 * 60 * 1000;
}

/** R4: what RALE decided, when it was RALE that settled it (a decided return reads like any other return). */
function decisionStage(dispute: Dispute, isSeller: boolean): string | null {
  switch (dispute.decision) {
    case "full_refund":
      return isSeller
        ? "RALE decided the buyer gets the price and postage back. You aren't paid for this order, and the postage comes off your next payout."
        : "RALE decided you get the price and postage back.";
    case "partial_refund":
      return `RALE decided on a partial refund of ${formatPrice(dispute.partial_refund_pence ?? 0)}${isSeller ? ", taken off your payout." : "."}`;
    case "rejected":
      return isSeller ? "RALE decided in your favour, so you'll be paid." : "RALE looked at the problem and decided against a refund.";
    default:
      return null;
  }
}

/** Where the dispute stands, in words for the buyer or the seller. */
export function disputeStage(dispute: Dispute, isSeller: boolean): string {
  const ralesDecision = decisionStage(dispute, isSeller);
  if (ralesDecision) {
    return ralesDecision;
  }
  switch (dispute.status) {
    case "awaiting_seller":
      return isSeller ? "The buyer reported a problem. Answer within 2 days." : "Waiting for the seller to answer, within 2 days.";
    case "partial_offered":
      return isSeller ? "You offered a partial refund. Waiting for the buyer." : "The seller offered a partial refund.";
    case "seller_replied":
      return isSeller ? "You replied. Waiting for the buyer." : "The seller replied with their side.";
    case "return_due":
      if (dispute.seller_missed) {
        return isSeller
          ? "You didn't answer within 2 days, so the buyer can return the piece and get the price and postage back."
          : "The seller didn't answer within 2 days. You can return the piece and get the price and postage back.";
      }
      return isSeller ? "You agreed to a return. Once it's back, the buyer gets the price and postage back, and the postage comes off your next payout."
        : "The seller agreed to a return. You get the price and postage back once it's with them.";
    case "partially_refunded":
      return "Settled with a partial refund.";
    case "withdrawn":
      return "The buyer closed this dispute.";
    case "escalated":
      return "Our team is looking at this and will decide within 3 working days.";
    case "return_not_booked":
      return isSeller
        ? "The buyer didn't book the return within 10 days, so the dispute closed and you'll be paid."
        : "You didn't book the return within 10 days, so the dispute closed.";
    case "rejected":
      return isSeller ? "RALE decided in your favour, so you'll be paid." : "RALE looked at the problem and decided against a refund.";
    case "refunded":
      return isSeller ? "The piece is back with you. The buyer got the price and postage back, and the postage comes off your next payout."
        : "The piece is back with the seller, and you got the price and postage back.";
  }
}

export type ReturnShipment = Pick<ReturnShipmentRow, "collection_starts_at" | "tracking">;

/** Where a return is, in words for the buyer or the seller. */
export function returnProgress(tracking: TrackingStage, isSeller: boolean): string {
  switch (tracking) {
    case "booked":
      return "Collection booked.";
    case "collected":
      return isSeller ? "Collected from the buyer, on its way back to you." : "Collected, on its way back to the seller.";
    case "out_for_delivery":
      return isSeller ? "Out for delivery to you." : "Out for delivery to the seller.";
    case "delivered":
      return isSeller ? "Delivered back to you." : "Back with the seller. Your refund is on its way.";
    case "failed":
      return "The return couldn't be delivered. We're looking into it.";
  }
}

export async function getDispute(orderId: string): Promise<Result<Dispute | null>> {
  const { data, error } = await supabase
    .from("disputes")
    .select(
      "order_id, buyer_id, seller_id, reason, description, photo_paths, status, respond_by, seller_missed, partial_refund_pence, seller_reply, seller_photo_paths, return_due_at, decision, decision_reason, order:orders (return_shipment:return_shipments (collection_starts_at, tracking))",
    )
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Loading dispute failed", error);
    return { ok: false, message: "We couldn't load this dispute. Check your connection and try again." };
  }
  if (!data) {
    return { ok: true, value: null };
  }
  const { order, ...dispute } = data;
  return { ok: true, value: { ...dispute, return_shipment: order?.return_shipment ?? null } };
}

/** Resizes and uploads one photo into my folder for this order. Returns its path. */
export async function uploadDisputePhoto(userId: string, orderId: string, imageUri: string): Promise<Result<string>> {
  let body: ArrayBuffer;
  try {
    const rendered = await ImageManipulator.manipulate(imageUri).resize({ width: PHOTO_WIDTH }).renderAsync();
    const resized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    body = await (await fetch(resized.uri)).arrayBuffer();
  } catch (error) {
    console.error("Preparing dispute photo failed", error);
    return { ok: false, message: "We couldn't use that photo. Try a different one." };
  }
  const path = `${userId}/${orderId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: "image/jpeg" });
  if (error) {
    console.error("Uploading dispute photo failed", error);
    return { ok: false, message: "We couldn't upload that photo. Try again." };
  }
  return { ok: true, value: path };
}

/** Links to the private photos that last an hour. A photo that can't be linked is left out and logged. */
export async function disputePhotoUrls(paths: string[]): Promise<string[]> {
  if (paths.length === 0) {
    return [];
  }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error) {
    console.error("Linking dispute photos failed", error);
    return [];
  }
  return data.flatMap((photo) => (photo.signedUrl ? [photo.signedUrl] : []));
}

export async function openDispute(orderId: string, reason: DisputeReason, description: string, photoPaths: string[]): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("disputes", {
    body: { action: "open", order_id: orderId, reason, description, photo_paths: photoPaths },
  });
  if (error) {
    return functionError(error, data, "Opening dispute", DISPUTE_ERROR);
  }
  return { ok: true, value: null };
}

export async function actOnDispute(orderId: string, step: DisputeAction): Promise<Result<null>> {
  return actOnDisputeBody(orderId, step, "Updating dispute");
}

async function actOnDisputeBody(orderId: string, body: Record<string, unknown>, what: string): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("disputes", { body: { ...body, order_id: orderId } });
  if (error) {
    return functionError(error, data, what, DISPUTE_ERROR);
  }
  return { ok: true, value: null };
}

/** The 2-hour windows the buyer can choose for the courier to collect the return. */
export async function getReturnSlots(orderId: string): Promise<Result<string[]>> {
  const { data, error } = await supabase.functions.invoke("disputes", { body: { action: "return_slots", order_id: orderId } });
  const slots: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "slots") : undefined;
  if (error || !Array.isArray(slots)) {
    return functionError(error, data, "Loading return times", DISPUTE_ERROR);
  }
  return { ok: true, value: slots.filter((slot) => typeof slot === "string") };
}

export async function bookReturn(orderId: string, startsAt: string): Promise<Result<null>> {
  return actOnDisputeBody(orderId, { action: "book_return", starts_at: startsAt }, "Booking return");
}
