import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Database } from "@/lib/database.types";
import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];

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
>;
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

/** True while a delivered order is still inside the 2 day window for reporting a problem. */
export function canOpenDispute(deliveredAt: string | null, now: Date): boolean {
  return deliveredAt !== null && now.getTime() - new Date(deliveredAt).getTime() <= 48 * 60 * 60 * 1000;
}

/** Where the dispute stands, in words for the buyer or the seller. */
export function disputeStage(dispute: Dispute, isSeller: boolean): string {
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
          ? "You didn't answer within 2 days, so the buyer can return the piece for a full refund."
          : "The seller didn't answer within 2 days. You can return the piece for a full refund.";
      }
      return isSeller ? "You agreed to a return. The buyer gets a full refund once it's back." : "The seller agreed to a return for a full refund.";
    case "partially_refunded":
      return "Settled with a partial refund.";
    case "withdrawn":
      return "The buyer closed this dispute.";
    case "escalated":
      return "Our team is looking at this and will decide within 3 working days.";
  }
}

export async function getDispute(orderId: string): Promise<Result<Dispute | null>> {
  const { data, error } = await supabase
    .from("disputes")
    .select(
      "order_id, buyer_id, seller_id, reason, description, photo_paths, status, respond_by, seller_missed, partial_refund_pence, seller_reply, seller_photo_paths",
    )
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Loading dispute failed", error);
    return { ok: false, message: "We couldn't load this dispute. Check your connection and try again." };
  }
  return { ok: true, value: data };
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
  const { data, error } = await supabase.functions.invoke("disputes", { body: { ...step, order_id: orderId } });
  if (error) {
    return functionError(error, data, "Updating dispute", DISPUTE_ERROR);
  }
  return { ok: true, value: null };
}
