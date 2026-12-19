// O3, C4, R3 and T6: runs every 5 minutes (a pg_cron job). Lapses requests that ran out of time, cancels and
// refunds standard orders the seller didn't confirm, settles disputes the seller didn't answer in 2 days, closes
// dispute returns not booked within 10 days, refunds buyers whose return has reached the seller, asks sellers
// over HMRC's reporting threshold for their tax details, takes what sellers owe off their payouts, and sends
// sellers the payouts that are due. O2 and O4: also books couriers whose booking failed, and asks CitySprint
// after every parcel on its way, because CitySprint never resends a tracking message RALE missed.
// Every step is safe to repeat, so a failed run is retried next time.
// Needs the STRIPE_SECRET_KEY and CRON_SECRET secrets. Deployed with --no-verify-jwt: the cron secret is the check.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

import { bookPaidShipments, trackOpenShipments } from "../_shared/courier-bookings.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
const cronSecret = Deno.env.get("CRON_SECRET") ?? "";

function sameSecret(given: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(cronSecret);
  if (cronSecret.length === 0 || a.length !== b.length) {
    return false;
  }
  return a.every((byte, index) => byte === b[index]);
}

Deno.serve(async (request) => {
  if (!sameSecret(request.headers.get("x-cron-secret") ?? "")) {
    return new Response("Not allowed", { status: 401 });
  }

  const { data: lapsed, error: lapseError } = await admin.rpc("lapse_requests");
  if (lapseError) {
    console.error("Lapsing requests failed", lapseError);
  }

  const { error: disputeError } = await admin.rpc("lapse_dispute_responses");
  if (disputeError) {
    console.error("Settling unanswered disputes failed", disputeError);
  }
  const { error: unbookedError } = await admin.rpc("lapse_unbooked_returns");
  if (unbookedError) {
    console.error("Closing unbooked returns failed", unbookedError);
  }

  const { data: due, error: dueError } = await admin.rpc("orders_to_cancel");
  if (dueError) {
    console.error("Finding orders to cancel failed", dueError);
    return Response.json({ lapsed: lapsed ?? 0, cancelled: 0, failed: 0 }, { status: 500 });
  }

  let cancelled = 0;
  let failed = 0;
  for (const order of due ?? []) {
    try {
      // Refund first: an order is only marked cancelled once the buyer's money is on its way back.
      if (order.stripe_payment_intent_id) {
        const payment = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (payment.status === "requires_capture") {
          // Never taken, only held: releasing the hold is the refund.
          await stripe.paymentIntents.cancel(payment.id, {}, { idempotencyKey: `release-${order.order_id}` });
        } else if (payment.status === "succeeded") {
          await stripe.refunds.create({ payment_intent: payment.id }, { idempotencyKey: `refund-${order.order_id}` });
        }
      }
      const { error } = await admin.rpc("cancel_order", { p_order_id: order.order_id });
      if (error) {
        throw error;
      }
      cancelled++;
    } catch (error) {
      failed++;
      console.error("Cancelling unconfirmed order failed", order.order_id, error);
    }
  }

  const couriers = await bookAndTrack();
  failed += couriers.failed;

  const returned = await refundReturns();
  // Before payouts go, so a seller whose payouts are now held for missing tax details isn't paid this run.
  const { error: taxError } = await admin.rpc("check_tax_thresholds");
  if (taxError) {
    console.error("Checking tax thresholds failed", taxError);
  }

  const { error: chargeError } = await admin.rpc("settle_seller_charges");
  if (chargeError) {
    // Payouts wait rather than go out without what the seller owes taken off.
    console.error("Settling seller charges failed", chargeError);
    return Response.json({ lapsed: lapsed ?? 0, cancelled, refunded: returned.refunded, failed: failed + returned.failed + 1, paid: 0 }, { status: 500 });
  }
  const sent = await sendPayouts();
  return Response.json({
    lapsed: lapsed ?? 0,
    cancelled,
    refunded: returned.refunded,
    failed: failed + returned.failed + sent.failed,
    paid: sent.paid,
  });
});

async function bookAndTrack(): Promise<{ failed: number }> {
  let failed = 0;
  try {
    failed += (await bookPaidShipments(admin, null)).failed;
  } catch (error) {
    failed++;
    console.error("Finding couriers to book failed", error);
  }
  try {
    failed += (await trackOpenShipments(admin)).failed;
  } catch (error) {
    failed++;
    console.error("Finding parcels to track failed", error);
  }
  return { failed };
}

// Refunds the buyer once their return is back with the seller. Refund first, then record it;
// the same Stripe refund comes back if a run is repeated.
async function refundReturns(): Promise<{ refunded: number; failed: number }> {
  const { data: due, error } = await admin.rpc("returns_to_refund");
  if (error) {
    console.error("Finding returns to refund failed", error);
    return { refunded: 0, failed: 1 };
  }
  let refunded = 0;
  let failed = 0;
  for (const item of due ?? []) {
    try {
      if (!item.stripe_payment_intent_id) {
        throw new Error("Order has no payment");
      }
      const refund = await stripe.refunds.create(
        {
          payment_intent: item.stripe_payment_intent_id,
          // A dispute return refunds the price and postage (never the RALE service fee); a change of mind
          // return refunds the amount worked out for it.
          amount: item.amount_pence,
          metadata: { order_id: item.order_id, reason: item.reason },
        },
        { idempotencyKey: `dispute-return-${item.order_id}` },
      );
      const { error: markError } = await admin.rpc("mark_return_refunded", { p_order_id: item.order_id, p_refund_id: refund.id });
      if (markError) {
        throw markError;
      }
      refunded++;
    } catch (refundError) {
      failed++;
      console.error("Refunding return failed", item.order_id, refundError);
    }
  }
  return { refunded, failed };
}

async function sendPayouts(): Promise<{ paid: number; failed: number }> {
  const { data: due, error } = await admin.rpc("payouts_to_send");
  if (error) {
    console.error("Finding payouts to send failed", error);
    return { paid: 0, failed: 1 };
  }
  let paid = 0;
  let failed = 0;
  for (const payout of due ?? []) {
    try {
      if (!payout.stripe_payment_intent_id) {
        throw new Error("Order has no payment");
      }
      // Tied to the buyer's charge, so Stripe sends it from that money even before it has settled.
      const payment = await stripe.paymentIntents.retrieve(payout.stripe_payment_intent_id);
      const charge = typeof payment.latest_charge === "string" ? payment.latest_charge : payment.latest_charge?.id;
      if (!charge) {
        throw new Error("Payment has no charge");
      }
      const transfer = await stripe.transfers.create(
        {
          amount: payout.amount_pence,
          currency: "gbp",
          destination: payout.stripe_account_id,
          source_transaction: charge,
          transfer_group: payout.order_id,
          metadata: { order_id: payout.order_id, payout_id: payout.payout_id },
        },
        { idempotencyKey: `payout-${payout.payout_id}` },
      );
      const { error: markError } = await admin.rpc("mark_payout_sent", { p_payout_id: payout.payout_id, p_transfer_id: transfer.id });
      if (markError) {
        throw markError;
      }
      paid++;
    } catch (error) {
      failed++;
      console.error("Sending payout failed", payout.payout_id, error);
    }
  }
  return { paid, failed };
}
