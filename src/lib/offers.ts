import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import { functionError } from "@/lib/function-error";
import { formatDeadline } from "@/lib/notifications";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type OfferRow = Database["public"]["Tables"]["offers"]["Row"];
type ListingRow = Database["public"]["Tables"]["listings"]["Row"];

export type Offer = Pick<
  OfferRow,
  "id" | "listing_id" | "buyer_id" | "seller_id" | "amount_pence" | "counter_pence" | "status" | "expires_at" | "hold_until"
> & { listing: Pick<ListingRow, "title" | "price_pence" | "front_photo_path"> | null };

/** Where an offer stands, from the point of view of time as well as its saved status. */
export type OfferStage = "waiting_for_seller" | "waiting_for_buyer" | "accepted" | "hold_ended" | "declined" | "expired";

const OFFER_ERROR = "Offers aren't working right now. Check your connection and try again.";
const LOAD_ERROR = "We couldn't load this offer. Check your connection and try again.";

export async function getOffer(id: string): Promise<Result<Offer | null>> {
  const { data, error } = await supabase
    .from("offers")
    .select("id, listing_id, buyer_id, seller_id, amount_pence, counter_pence, status, expires_at, hold_until, listing:listings (title, price_pence, front_photo_path)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Loading offer failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Sends the seller an offer. Returns the new offer's id. */
export async function makeOffer(listingId: string, amountPence: number): Promise<Result<string>> {
  const { data, error } = await supabase.functions.invoke("offers", {
    body: { action: "make", listing_id: listingId, amount_pence: amountPence },
  });
  const offerId = typeof data === "object" && data !== null ? Reflect.get(data, "offer_id") : undefined;
  if (error || typeof offerId !== "string") {
    return functionError(error, data, "Making offer", OFFER_ERROR);
  }
  return { ok: true, value: offerId };
}

/** The seller accepts, counters or declines; the buyer accepts or declines a counter. */
export async function answerOffer(offerId: string, action: "accept" | "decline" | "counter", counterPence?: number): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("offers", {
    body: { action, offer_id: offerId, counter_pence: counterPence },
  });
  const outcome = typeof data === "object" && data !== null ? Reflect.get(data, "outcome") : undefined;
  if (error || typeof outcome !== "string") {
    return functionError(error, data, "Answering offer", OFFER_ERROR);
  }
  return { ok: true, value: null };
}

/** The lowest offer the seller will accept on their own listing, or null if they haven't set one. */
export async function getLowestOffer(listingId: string): Promise<Result<number | null>> {
  const { data, error } = await supabase.from("listing_offer_floors").select("lowest_offer_pence").eq("listing_id", listingId).maybeSingle();
  if (error) {
    console.error("Loading lowest offer failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data?.lowest_offer_pence ?? null };
}

export async function setLowestOffer(listingId: string, pence: number | null): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_lowest_offer", { p_listing_id: listingId, p_lowest_offer_pence: pence ?? undefined });
  return error ? failure("Saving lowest offer", error) : { ok: true, value: null };
}

export function offerStage(offer: Offer, now: Date): OfferStage {
  switch (offer.status) {
    case "pending":
      return new Date(offer.expires_at) > now ? "waiting_for_seller" : "expired";
    case "countered":
      return new Date(offer.expires_at) > now ? "waiting_for_buyer" : "expired";
    case "accepted":
      return offer.hold_until && new Date(offer.hold_until) > now ? "accepted" : "hold_ended";
    case "declined":
      return "declined";
  }
}

/** The price on the table: the seller's counter if there is one, otherwise the buyer's offer. */
export function offerPrice(offer: Offer): number {
  return offer.counter_pence ?? offer.amount_pence;
}

/** The short label on an offer, for the person looking at it. */
export function offerStatusLabel(offer: Offer, isSeller: boolean, now: Date): string {
  switch (offerStage(offer, now)) {
    case "waiting_for_seller":
      return isSeller ? `Answer by ${formatDeadline(offer.expires_at)}` : "Waiting for the seller";
    case "waiting_for_buyer":
      return isSeller ? "Waiting for the buyer" : `Answer by ${formatDeadline(offer.expires_at)}`;
    case "accepted":
      return offer.hold_until ? `Accepted. Held until ${formatDeadline(offer.hold_until)}` : "Accepted";
    case "hold_ended":
      return "Accepted, but the hold has ended";
    case "declined":
      return "Declined";
    case "expired":
      return "Expired";
  }
}

/** Three offers to tap, about 10%, 15% and 20% off, in whole pounds. */
export function suggestedOffers(pricePence: number): number[] {
  const amounts = [0.9, 0.85, 0.8].map((share) => Math.floor((pricePence * share) / 100) * 100).filter((pence) => pence >= 100 && pence < pricePence);
  return [...new Set(amounts)];
}
