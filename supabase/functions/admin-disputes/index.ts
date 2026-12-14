// R4 Escalate to RALE, for Admins: "photos" gives short lived links to a dispute's photos; "decide" records a
// decision, sending any refund to Stripe first. The database checks the decision and that the caller is an Admin.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

// Web pages that may call this function. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const DECISIONS = ["full_refund", "partial_refund", "return_required", "rejected"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRY_AGAIN = "That didn't work. Try again.";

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

function field(body: unknown, key: string): unknown {
  return typeof body === "object" && body !== null ? Reflect.get(body, key) : undefined;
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
  const { data: role, error: roleError } = await admin.rpc("team_role_of", { p_user_id: auth.user.id });
  if (roleError) {
    console.error("Checking team role failed", roleError);
    return json({ error: TRY_AGAIN }, 500);
  }
  if (role !== "admin") {
    return json({ error: "Only Admins decide disputes." }, 403);
  }

  const body: unknown = await request.json().catch(() => null);
  const action = field(body, "action");
  const orderId = field(body, "order_id");
  if (typeof orderId !== "string" || !UUID.test(orderId)) {
    return json({ error: "Unknown dispute." }, 400);
  }

  if (action === "photos") {
    const { data: dispute, error } = await admin.from("disputes").select("photo_paths, seller_photo_paths").eq("order_id", orderId).single();
    if (error) {
      console.error("Loading dispute photos failed", error);
      return json({ error: TRY_AGAIN }, 500);
    }
    const paths = [...dispute.photo_paths, ...dispute.seller_photo_paths];
    if (paths.length === 0) {
      return json({ urls: {} });
    }
    const { data: signed, error: signError } = await admin.storage.from("dispute-photos").createSignedUrls(paths, 3600);
    if (signError) {
      console.error("Signing dispute photos failed", signError);
      return json({ error: TRY_AGAIN }, 500);
    }
    return json({ urls: Object.fromEntries(signed.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl]] : []))) });
  }

  if (action !== "decide") {
    return json({ error: "Unknown request." }, 400);
  }
  const decision = field(body, "decision");
  const reason = field(body, "reason");
  const amount = field(body, "amount_pence");
  if (typeof decision !== "string" || !DECISIONS.includes(decision)) {
    return json({ error: "Choose full refund, partial refund, return required or rejected." }, 400);
  }
  if (typeof reason !== "string" || reason.trim().length === 0 || reason.length > 1000) {
    return json({ error: "Give a reason both sides will see." }, 400);
  }
  if (amount !== undefined && amount !== null && !Number.isInteger(amount)) {
    return json({ error: "Enter the refund in pounds and pence." }, 400);
  }
  const amountPence = typeof amount === "number" ? amount : null;

  const { data: rows, error: checkError } = await admin.rpc("dispute_decision_refund", {
    p_order_id: orderId,
    p_decision: decision,
    p_amount_pence: amountPence,
  });
  if (checkError) {
    return checkError.code === "22023" ? json({ error: checkError.message }, 409) : json({ error: TRY_AGAIN }, 500);
  }
  const refund = rows?.[0];
  let refundId: string | null = null;
  if (refund?.refund_pence) {
    if (!refund.stripe_payment_intent_id) {
      console.error("Dispute order has no payment", orderId);
      return json({ error: TRY_AGAIN }, 500);
    }
    try {
      // The same key every time, so deciding twice never refunds twice.
      const made = await stripe.refunds.create(
        { payment_intent: refund.stripe_payment_intent_id, amount: refund.refund_pence, metadata: { order_id: orderId, reason: `dispute_${decision}` } },
        { idempotencyKey: `dispute-decision-${orderId}` },
      );
      refundId = made.id;
    } catch (refundError) {
      console.error("Dispute refund failed", orderId, refundError);
      return json({ error: "Stripe couldn't send the refund. Try again." }, 502);
    }
  }

  const { error: recordError } = await admin.rpc("record_dispute_decision", {
    p_order_id: orderId,
    p_admin_id: auth.user.id,
    p_decision: decision,
    p_amount_pence: refund?.refund_pence ?? null,
    p_reason: reason,
    p_refund_id: refundId,
  });
  if (recordError) {
    console.error("Recording dispute decision failed", orderId, recordError);
    return json({ error: TRY_AGAIN }, 500);
  }
  return json({ decided: true });
});
