// Same day and next day orders are requests. "send" asks the seller (no payment yet). Once the seller
// accepts, "pay" opens Stripe for the buyer, who has until the order's pay_by time.
// Needs the STRIPE_SECRET_KEY secret (a test key until M4).
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
// Where Stripe may send the buyer back to: the web app in development, the installed app, Expo Go.
const RETURN_URL_STARTS = ["http://localhost:8081/", "rale://", "exp://"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Stripe won't let a payment page close sooner than this.
const STRIPE_MINIMUM_MINUTES = 30;
const TRY_AGAIN = "That isn't working right now. Try again.";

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

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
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
    return json({ error: "Sign in to continue." }, 401);
  }
  const buyerId = auth.user.id;

  const body: unknown = await request.json().catch(() => null);
  const action = field(body, "action");
  const orderId = field(body, "order_id");
  if ((action !== "send" && action !== "pay") || typeof orderId !== "string" || !UUID.test(orderId)) {
    return json({ error: "Send an action (send or pay) and an order." }, 400);
  }

  if (action === "send") {
    const { error } = await admin.rpc("send_request", { p_order_id: orderId, p_buyer_id: buyerId });
    if (error?.code === "23505") {
      return json({ error: "Some pieces are no longer available. Go back to your bag." }, 409);
    }
    if (error?.code === "P0002") {
      return json({ error: "We couldn't find that request." }, 404);
    }
    if (error) {
      console.error("Sending request failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    return json({ sent: true });
  }

  const returnUrl = field(body, "return_url");
  if (typeof returnUrl !== "string" || returnUrl.length > 300 || !RETURN_URL_STARTS.some((start) => returnUrl.startsWith(start))) {
    return json({ error: "The app sent a return address RALE doesn't recognise." }, 400);
  }

  const { data: rows, error: loadError } = await admin.rpc("request_to_pay", { p_order_id: orderId, p_buyer_id: buyerId });
  if (loadError) {
    console.error("Loading request to pay failed", loadError);
    return json({ error: TRY_AGAIN }, 500);
  }
  const order = rows?.[0];
  if (!order || !order.pay_by) {
    return json({ error: "This request can't be paid for any more." }, 409);
  }

  try {
    // A page already open for this order is reused, so two taps never make two payments.
    if (order.stripe_checkout_session_id) {
      const existing = await stripe.checkout.sessions.retrieve(order.stripe_checkout_session_id);
      if (existing.status === "open" && existing.url) {
        return json({ checkout_url: existing.url });
      }
      if (existing.status === "complete") {
        return json({ error: "You've already paid for this order." }, 409);
      }
    }
    const line = (name: string, pence: number) => ({
      quantity: 1,
      price_data: { currency: "gbp", unit_amount: pence, product_data: { name } },
    });
    const closes = Math.max(new Date(order.pay_by).getTime(), Date.now() + STRIPE_MINIMUM_MINUTES * 60000 + 60000);
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: order.order_id,
        metadata: { order_id: order.order_id },
        payment_intent_data: { capture_method: "manual", metadata: { order_id: order.order_id } },
        line_items: [
          ...order.titles.map((title: string, index: number) => line(title, order.prices[index])),
          line("Postage", order.postage_pence),
          line("Buyer protection fee", order.fee_pence),
        ],
        expires_at: Math.floor(closes / 1000),
        success_url: `${returnUrl}order/${order.order_id}?paying=1`,
        cancel_url: `${returnUrl}order/${order.order_id}`,
      },
      // Keyed on the page it replaces, so taps racing each other get the same new page.
      { idempotencyKey: `pay-${order.order_id}-${order.stripe_checkout_session_id ?? "first"}` },
    );
    const { error } = await admin.rpc("set_order_checkout_session", { p_order_id: order.order_id, p_session_id: session.id });
    if (error) {
      throw error;
    }
    return json({ checkout_url: session.url });
  } catch (error) {
    console.error("Opening Stripe for a request failed", orderId, error);
    return json({ error: "Payment isn't working right now. Try again." }, 502);
  }
});
