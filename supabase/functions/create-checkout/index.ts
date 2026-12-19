// C2: prices a checkout on the server, saves the order and opens a Stripe Checkout page for it.
// The page offers Apple Pay, Google Pay and card. The card is only authorised here; stripe-webhook takes
// the payment once it has checked every piece is still for sale.
// Same day postage is CitySprint's live quote for the journey once its secrets are set (_shared/citysprint-api.ts);
// next day and standard are the flat prices in postage_prices.
// Needs the STRIPE_SECRET_KEY secret (a test key until M4). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

import { citySprintConfigured, quoteSameDay } from "../_shared/citysprint-api.ts";
import { arrivalDate, isProblem, priceCheckout, readRequest } from "./pricing.ts";

const CHECKOUT_MINUTES = 30;
// A seller has up to 2 hours to accept and must pick a window at least an hour ahead: quote from an hour from now.
const QUOTE_NOTICE_MINUTES = 60;
// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];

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

  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to check out." }, 401);
  }

  const checkout = readRequest(await request.json().catch(() => null));
  if (isProblem(checkout)) {
    return json({ error: checkout.message }, 400);
  }

  const [pieces, postage, london] = await Promise.all([
    admin.rpc("checkout_pieces", { p_listing_ids: checkout.listingIds, p_buyer_id: auth.user.id }),
    admin.from("postage_prices").select("price_pence").eq("speed", checkout.deliverySpeed).single(),
    admin.rpc("postcode_in_london", { p_postcode: checkout.address.postcode }),
  ]);
  if (pieces.error || postage.error || london.error) {
    console.error("Loading checkout failed", pieces.error ?? postage.error ?? london.error);
    return json({ error: "Checkout isn't working right now. Try again." }, 500);
  }

  const now = new Date();
  const priceWith = (postagePence: number) =>
    priceCheckout({ buyerId: auth.user.id, request: checkout, pieces: pieces.data, postagePence, addressInLondon: london.data === true, now });
  let priced = priceWith(postage.data.price_pence);
  if (isProblem(priced)) {
    return json({ error: priced.message, unavailable: priced.unavailable ?? [] }, 409);
  }
  if (checkout.deliverySpeed === "same_day" && citySprintConfigured()) {
    const quoted = await quoteForSeller(priced.sellerId, checkout.address.postcode, now);
    if ("message" in quoted) {
      return json({ error: quoted.message }, 409);
    }
    priced = priceWith(quoted.pence);
    if (isProblem(priced)) {
      return json({ error: priced.message, unavailable: priced.unavailable ?? [] }, 409);
    }
  }

  const { data: order, error: orderError } = await admin.rpc("create_order", {
    p_buyer_id: auth.user.id,
    p_seller_id: priced.sellerId,
    p_listing_ids: checkout.listingIds,
    p_delivery_speed: checkout.deliverySpeed,
    p_delivery_name: checkout.address.name,
    p_delivery_address: checkout.address.address,
    p_delivery_town: checkout.address.town,
    p_delivery_postcode: checkout.address.postcode,
    p_postage_pence: priced.postagePence,
    p_fee_pence: priced.feePence,
    p_arrives_on: arrivalDate(checkout.deliverySpeed, now),
  });
  if (orderError || !order) {
    console.error("Saving order failed", orderError);
    return json({ error: "Checkout isn't working right now. Try again." }, 500);
  }
  if (order.total_pence !== priced.totalPence) {
    // A price changed between pricing and saving. Stop rather than charge a total the buyer didn't see.
    console.error("Order total changed while saving", order.id);
    return json({ error: "A price just changed. Go back to your bag and try again." }, 409);
  }

  const summary = {
    order_id: order.id,
    items_pence: order.items_pence,
    postage_pence: order.postage_pence,
    fee_pence: order.fee_pence,
    total_pence: order.total_pence,
    arrives_on: order.arrives_on,
  };
  // Same day and next day are requests: the buyer pays only after the seller accepts (delivery-request).
  if (checkout.deliverySpeed !== "standard") {
    return json({ ...summary, checkout_url: null, is_request: true });
  }

  const items = priced.pieces.filter((piece) => checkout.listingIds.includes(piece.id));
  const line = (name: string, pence: number) => ({
    quantity: 1,
    price_data: { currency: "gbp", unit_amount: pence, product_data: { name } },
  });
  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: order.id,
        metadata: { order_id: order.id },
        payment_intent_data: { capture_method: "manual", metadata: { order_id: order.id } },
        line_items: [
          ...items.map((piece) => line(piece.title, piece.price_pence ?? 0)),
          line("Postage", priced.postagePence),
          line("RALE service fee", priced.feePence),
        ],
        expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
        success_url: `${checkout.returnUrl}order/${order.id}`,
        cancel_url: `${checkout.returnUrl}bag`,
      },
      { idempotencyKey: `checkout-${order.id}` },
    );
    const { error: sessionError } = await admin.rpc("set_order_checkout_session", {
      p_order_id: order.id,
      p_session_id: session.id,
    });
    if (sessionError) {
      throw sessionError;
    }
    return json({ ...summary, checkout_url: session.url, is_request: false });
  } catch (error) {
    console.error("Opening Stripe checkout failed", order.id, error);
    // The buyer can't pay for this order, so close it rather than leave it waiting forever.
    const { error: expireError } = await admin.rpc("expire_order", { p_order_id: order.id });
    if (expireError) {
      console.error("Closing unpayable order failed", order.id, expireError);
    }
    return json({ error: "Payment isn't working right now. Try again." }, 502);
  }
});

/** CitySprint's same day price from the seller's collection address to the buyer's postcode. */
async function quoteForSeller(sellerId: string, buyerPostcode: string, now: Date): Promise<{ pence: number } | { message: string }> {
  const unavailable = { message: "Same day delivery can't be priced right now. Try again, or choose next day." };
  const { data: settings, error } = await admin.from("seller_settings").select("collection_postcode").eq("seller_id", sellerId).maybeSingle();
  if (error || !settings?.collection_postcode) {
    console.error("Loading the seller's collection postcode failed", sellerId, error);
    return unavailable;
  }
  try {
    const quote = await quoteSameDay(settings.collection_postcode, buyerPostcode, new Date(now.getTime() + QUOTE_NOTICE_MINUTES * 60000));
    return quote ?? { message: "CitySprint can't do same day delivery to this address today. Choose next day instead." };
  } catch (quoteError) {
    console.error("CitySprint same day quote failed", sellerId, quoteError);
    return unavailable;
  }
}
