// O3: runs every 5 minutes (a pg_cron job). Lapses requests that ran out of time, and cancels and refunds
// standard orders the seller didn't confirm. Every step is safe to repeat, so a failed run is retried next time.
// Needs the STRIPE_SECRET_KEY and CRON_SECRET secrets. Deployed with --no-verify-jwt: the cron secret is the check.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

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

  return Response.json({ lapsed: lapsed ?? 0, cancelled, failed });
});
