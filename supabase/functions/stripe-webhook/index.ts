// C5: Stripe tells RALE about payments here. Every message's signature is checked; anything that fails
// is rejected and logged. Stripe can send the same message more than once, so every step is safe to repeat:
// complete_order and expire_order only change an order still awaiting payment, and the payment is only
// taken or cancelled while Stripe still holds it.
// Deployed with --no-verify-jwt, because Stripe signs its messages instead of sending a Supabase login.
// Needs the STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET secrets, and CitySprint's (see _shared/citysprint-api.ts).
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

import { bookPaidShipments } from "../_shared/courier-bookings.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (request) => {
  const signature = request.headers.get("Stripe-Signature") ?? "";
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret, undefined, cryptoProvider);
  } catch (error) {
    console.warn("Rejected a webhook with a bad signature", error);
    return new Response("Bad signature", { status: 400 });
  }

  try {
    if (event.type === "payment_intent.amount_capturable_updated") {
      await paymentAuthorised(event.data.object);
    } else if (event.type === "checkout.session.expired") {
      await checkoutExpired(event.data.object);
    }
    return new Response("ok");
  } catch (error) {
    // A 500 makes Stripe send the message again later.
    console.error("Handling webhook failed", event.id, event.type, error);
    return new Response("Failed", { status: 500 });
  }
});

async function paymentAuthorised(authorised: Stripe.PaymentIntent) {
  const orderId = authorised.metadata.order_id;
  if (!orderId) {
    console.warn("Payment without an order", authorised.id);
    return;
  }
  const { data: status, error } = await admin.rpc("complete_order", {
    p_order_id: orderId,
    p_payment_intent_id: authorised.id,
    p_amount_pence: authorised.amount_capturable,
  });
  if (error) {
    throw error;
  }

  // Look again rather than trust this message's copy: a repeat may arrive after the payment was settled.
  const payment = await stripe.paymentIntents.retrieve(authorised.id);
  if (payment.status !== "requires_capture") {
    return;
  }
  if (status === "placed") {
    await stripe.paymentIntents.capture(payment.id, {}, { idempotencyKey: `capture-${orderId}` });
    // An accepted request already has its collection time: book the courier now. A failure is recorded and
    // retried by process-deadlines, so it never makes Stripe send this message again.
    await bookPaidShipments(admin, orderId).catch((error) => console.error("Booking after payment failed", orderId, error));
  } else {
    // A piece sold first, or the checkout expired: release the hold so the buyer isn't charged.
    await stripe.paymentIntents.cancel(payment.id, {}, { idempotencyKey: `cancel-${orderId}` });
  }
}

async function checkoutExpired(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) {
    return;
  }
  const { error } = await admin.rpc("expire_order", { p_order_id: orderId });
  if (error) {
    throw error;
  }
}
