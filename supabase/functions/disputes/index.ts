// R2 and R3: buyers open disputes, sellers respond, buyers accept a partial refund, either side escalates,
// buyers of business sellers ask for a change of mind return (R1), and buyers book the courier for a return. The rules (2 day windows, photos, amounts) are checked in the
// database; refunds go through Stripe here, and the refund after a return in the process-deadlines function.
// Needs the STRIPE_SECRET_KEY secret.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

import { bookCollection } from "../arrange-delivery/courier.ts";
import { collectionSlots } from "../arrange-delivery/delivery.ts";
import { OUTCOME_MESSAGES, readDisputeRequest } from "./request.ts";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const TRY_AGAIN = "Disputes aren't working right now. Try again.";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "");

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin || !WEB_ORIGINS.includes(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const answer = (outcome: unknown, done: string[]) =>
    typeof outcome === "string" && done.includes(outcome)
      ? json({ outcome })
      : json({ error: (typeof outcome === "string" && OUTCOME_MESSAGES[outcome]) || TRY_AGAIN }, 409);

  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to continue." }, 401);
  }
  const userId = auth.user.id;

  const dispute = readDisputeRequest(await request.json().catch(() => null));
  if ("message" in dispute) {
    return json({ error: dispute.message }, 400);
  }

  if (dispute.action === "open") {
    const { data, error } = await admin.rpc("open_dispute", {
      p_order_id: dispute.orderId,
      p_buyer_id: userId,
      p_reason: dispute.reason,
      p_description: dispute.description,
      p_photo_paths: dispute.photoPaths,
    });
    if (error) {
      console.error("Opening dispute failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return answer(data, ["opened"]);
  }

  if (dispute.action === "accept_return" || dispute.action === "partial_refund" || dispute.action === "reply") {
    const { data, error } = await admin.rpc("respond_to_dispute", {
      p_order_id: dispute.orderId,
      p_seller_id: userId,
      p_action: dispute.action,
      p_amount_pence: dispute.action === "partial_refund" ? dispute.amountPence : null,
      p_reply: dispute.action === "reply" ? dispute.reply : null,
      p_photo_paths: dispute.action === "reply" ? dispute.photoPaths : [],
    });
    if (error) {
      console.error("Responding to dispute failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return answer(data, ["responded"]);
  }

  if (dispute.action === "accept_partial") {
    return acceptPartialRefund(dispute.orderId, userId, json);
  }

  if (dispute.action === "request_return") {
    const { data, error } = await admin.rpc("request_change_of_mind_return", {
      p_order_id: dispute.orderId,
      p_buyer_id: userId,
      p_listing_ids: dispute.listingIds,
    });
    if (error) {
      console.error("Requesting return failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return answer(data, ["requested"]);
  }

  if (dispute.action === "return_slots" || dispute.action === "book_return") {
    return bookReturn(dispute.orderId, userId, dispute.action === "book_return" ? dispute.startsAt : null, json);
  }

  const { data, error } = await admin.rpc("answer_dispute", { p_order_id: dispute.orderId, p_user_id: userId, p_action: dispute.action });
  if (error) {
    console.error("Answering dispute failed", error);
    return json({ error: TRY_AGAIN }, 500);
  }
  return answer(data, ["escalated", "withdrawn"]);
});

// Refunds first, then records it. Tapping twice gives the same Stripe refund, so the buyer is never paid twice.
async function acceptPartialRefund(
  orderId: string,
  buyerId: string,
  json: (body: Record<string, unknown>, status?: number) => Response,
): Promise<Response> {
  const { data, error } = await admin.rpc("partial_refund_to_send", { p_order_id: orderId, p_buyer_id: buyerId });
  const refund = data?.[0];
  if (error) {
    console.error("Loading partial refund failed", error);
    return json({ error: TRY_AGAIN }, 500);
  }
  if (!refund?.stripe_payment_intent_id) {
    return json({ error: OUTCOME_MESSAGES.not_open }, 409);
  }
  try {
    const made = await stripe.refunds.create(
      { payment_intent: refund.stripe_payment_intent_id, amount: refund.amount_pence, metadata: { order_id: orderId, reason: "dispute" } },
      { idempotencyKey: `dispute-partial-${orderId}` },
    );
    const { error: markError } = await admin.rpc("mark_partial_refunded", { p_order_id: orderId, p_refund_id: made.id });
    if (markError) {
      throw markError;
    }
  } catch (refundError) {
    console.error("Partial refund failed", orderId, refundError);
    return json({ error: TRY_AGAIN }, 500);
  }
  return json({ outcome: "refunded" });
}

// Lists collection times for the return (with no `startsAt`), or books one. Returns travel at standard speed.
async function bookReturn(
  orderId: string,
  buyerId: string,
  startsAt: string | null,
  json: (body: Record<string, unknown>, status?: number) => Response,
): Promise<Response> {
  const { data, error } = await admin.rpc("return_to_book", { p_order_id: orderId, p_buyer_id: buyerId });
  const toBook = data?.[0];
  if (error) {
    console.error("Loading return to book failed", error);
    return json({ error: TRY_AGAIN }, 500);
  }
  if (!toBook) {
    return json({ error: OUTCOME_MESSAGES.not_open }, 409);
  }
  if (toBook.booked) {
    return json({ error: OUTCOME_MESSAGES.already_booked }, 409);
  }
  if (!toBook.seller_postcode) {
    return json({ error: "The seller hasn't added the address returns go back to yet. We've asked them to." }, 409);
  }
  const slots = collectionSlots("standard", new Date());
  if (!startsAt) {
    return json({ slots });
  }
  if (!slots.includes(startsAt)) {
    return json({ error: "That collection time isn't available any more. Choose another." }, 409);
  }
  try {
    const booking = await bookCollection({ orderNumber: toBook.order_number, startsAt, postcode: toBook.buyer_postcode });
    const { data: outcome, error: saveError } = await admin.rpc("save_return_shipment", {
      p_order_id: orderId,
      p_buyer_id: buyerId,
      p_starts_at: startsAt,
      p_courier_reference: booking.reference,
    });
    if (saveError) {
      throw saveError;
    }
    if (outcome !== "booked") {
      return json({ error: OUTCOME_MESSAGES[String(outcome)] ?? TRY_AGAIN }, 409);
    }
  } catch (bookError) {
    console.error("Booking return failed", orderId, bookError);
    return json({ error: TRY_AGAIN }, 502);
  }
  return json({ outcome: "booked" });
}
