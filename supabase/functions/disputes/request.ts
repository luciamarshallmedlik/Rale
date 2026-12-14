// Checks what the app asks the disputes function to do.
export const DISPUTE_REASONS = ["wrong_item", "wrong_size", "undisclosed_damage", "not_authentic", "didnt_arrive", "other"] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

export type DisputeRequest =
  | { action: "open"; orderId: string; reason: DisputeReason; description: string; photoPaths: string[] }
  | { action: "accept_return"; orderId: string }
  | { action: "partial_refund"; orderId: string; amountPence: number }
  | { action: "reply"; orderId: string; reply: string; photoPaths: string[] }
  | { action: "book_return"; orderId: string; startsAt: string }
  | { action: "request_return"; orderId: string; listingIds: string[] }
  | { action: "accept_partial" | "escalate" | "withdraw" | "return_slots"; orderId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIMPLE_ACTIONS = ["accept_return", "accept_partial", "escalate", "withdraw", "return_slots"] as const;

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function readPhotos(value: unknown): string[] | null {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > 6 || !value.every((path) => typeof path === "string" && path.length <= 300)) {
    return null;
  }
  return value;
}

export function readDisputeRequest(body: unknown): DisputeRequest | { message: string } {
  const action = field(body, "action");
  const orderId = field(body, "order_id");
  if (typeof orderId !== "string" || !UUID.test(orderId)) {
    return { message: "Choose an order." };
  }
  const photoPaths = readPhotos(field(body, "photo_paths"));
  if (photoPaths === null) {
    return { message: "Add up to 6 photos." };
  }
  if (action === "open") {
    const reason = DISPUTE_REASONS.find((known) => known === field(body, "reason"));
    const description = field(body, "description");
    if (!reason) {
      return { message: "Choose what went wrong." };
    }
    if (typeof description !== "string" || description.trim().length < 10 || description.length > 2000) {
      return { message: "Describe the problem in 10 to 2,000 characters." };
    }
    return { action, orderId, reason, description, photoPaths };
  }
  if (action === "partial_refund") {
    const amountPence = field(body, "amount_pence");
    if (typeof amountPence !== "number" || !Number.isInteger(amountPence) || amountPence < 100) {
      return { message: "Offer a refund of at least £1." };
    }
    return { action, orderId, amountPence };
  }
  if (action === "reply") {
    const reply = field(body, "reply");
    if (typeof reply !== "string" || reply.trim().length === 0 || reply.length > 2000) {
      return { message: "Write your reply in up to 2,000 characters." };
    }
    return { action, orderId, reply, photoPaths };
  }
  if (action === "request_return") {
    const listingIds = field(body, "listing_ids");
    if (!Array.isArray(listingIds) || listingIds.length === 0 || listingIds.length > 50 || !listingIds.every((id) => typeof id === "string" && UUID.test(id))) {
      return { message: "Choose the pieces to return." };
    }
    return { action, orderId, listingIds };
  }
  if (action === "book_return") {
    const startsAt = field(body, "starts_at");
    if (typeof startsAt !== "string" || Number.isNaN(Date.parse(startsAt))) {
      return { message: "Choose a collection time." };
    }
    return { action, orderId, startsAt };
  }
  const simple = SIMPLE_ACTIONS.find((known) => known === action);
  if (!simple) {
    return { message: "Unknown action." };
  }
  return { action: simple, orderId };
}

/** What the buyer or seller is told when a dispute step can't go ahead. */
export const OUTCOME_MESSAGES: Record<string, string> = {
  not_found: "We couldn't find that order.",
  already_open: "There's already a problem reported for this order.",
  not_delivered: "You can report a problem once the order has been delivered.",
  too_late: "Problems need reporting within 2 days of delivery.",
  bad_description: "Describe the problem in 10 to 2,000 characters.",
  bad_photos: "Some photos didn't upload. Add them again.",
  photos_needed: "Add at least one photo of the problem.",
  not_open: "This can't be done any more. The dispute may have moved on.",
  bad_amount: "A partial refund needs to be at least £1 and less than the price.",
  bad_reply: "Write your reply in up to 2,000 characters.",
  already_booked: "The return is already booked.",
  return_open: "You've already asked to return this order.",
  not_business: "Change of mind returns are only for pieces bought from business sellers.",
  already_requested: "You've already asked to return this order.",
  dispute_open: "There's a problem reported for this order, so it's handled there instead.",
  bad_pieces: "Some of those pieces can't be returned for a change of mind.",
  too_small: "Returning these would cost more than the refund. Choose more pieces or keep them.",
};
