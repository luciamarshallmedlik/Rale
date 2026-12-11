// Checks what the app asks the offers function to do.
export type OfferRequest =
  | { action: "make"; listingId: string; amountPence: number }
  | { action: "accept" | "decline"; offerId: string }
  | { action: "counter"; offerId: string; counterPence: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function isPence(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 1000000;
}

export function readOfferRequest(body: unknown): OfferRequest | { message: string } {
  const action = field(body, "action");
  if (action === "make") {
    const listingId = field(body, "listing_id");
    const amountPence = field(body, "amount_pence");
    if (typeof listingId !== "string" || !UUID.test(listingId)) {
      return { message: "Choose a piece." };
    }
    if (!isPence(amountPence)) {
      return { message: "Offer between £1 and £10,000." };
    }
    return { action, listingId, amountPence };
  }
  const offerId = field(body, "offer_id");
  if (action !== "accept" && action !== "decline" && action !== "counter") {
    return { message: "action must be make, accept, counter or decline." };
  }
  if (typeof offerId !== "string" || !UUID.test(offerId)) {
    return { message: "Choose an offer." };
  }
  if (action === "counter") {
    const counterPence = field(body, "counter_pence");
    return isPence(counterPence) ? { action, offerId, counterPence } : { message: "Counter between £1 and £10,000." };
  }
  return { action, offerId };
}

/** What the buyer or seller is told when an offer can't go ahead. */
export const OUTCOME_MESSAGES: Record<string, string> = {
  unavailable: "This piece isn't available for offers right now.",
  own_listing: "You can't make an offer on your own piece.",
  blocked: "You can't make an offer on this piece.",
  not_below_price: "Offers need to be below the price. You can buy it at the full price instead.",
  too_low: "That's below the lowest offer the seller will accept. Try a higher offer.",
  already_open: "You already have an offer on this piece.",
  bad_counter: "A counter needs to be above the buyer's offer and below your price.",
  not_open: "This offer can't be answered any more. It may have expired or already been answered.",
};
