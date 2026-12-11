// C4: sellers set up payouts on Stripe's own pages. Stripe checks their ID and takes their bank account and
// the tax details RALE reports to HMRC, so none of it passes through RALE.
// "start" returns a Stripe link to begin or continue setup. "refresh" reads back how far setup has got.
// Needs the STRIPE_SECRET_KEY secret, and Stripe Connect switched on in the Stripe dashboard.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import Stripe from "npm:stripe@23.3.0";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
// Where Stripe may send the seller back to: the web app in development, the installed app, Expo Go.
const RETURN_URL_STARTS = ["http://localhost:8081/", "rale://", "exp://"];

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
    return json({ error: "Sign in to set up payouts." }, 401);
  }
  const sellerId = auth.user.id;

  const body: unknown = await request.json().catch(() => null);
  const action = field(body, "action");
  const returnUrl = field(body, "return_url");
  if (action !== "start" && action !== "refresh") {
    return json({ error: "action must be start or refresh." }, 400);
  }

  const { data: saved, error: loadError } = await admin
    .from("payout_accounts")
    .select("stripe_account_id")
    .eq("seller_id", sellerId)
    .maybeSingle();
  if (loadError) {
    console.error("Loading payout account failed", loadError);
    return json({ error: "Payouts aren't working right now. Try again." }, 500);
  }

  try {
    if (action === "refresh") {
      if (!saved) {
        return json({ has_account: false, details_submitted: false, payouts_enabled: false });
      }
      const account = await stripe.accounts.retrieve(saved.stripe_account_id);
      const status = { details_submitted: account.details_submitted, payouts_enabled: account.payouts_enabled };
      const { error } = await admin.rpc("set_payout_account_status", {
        p_seller_id: sellerId,
        p_details_submitted: status.details_submitted,
        p_payouts_enabled: status.payouts_enabled,
      });
      if (error) {
        throw error;
      }
      return json({ has_account: true, ...status });
    }

    if (typeof returnUrl !== "string" || returnUrl.length > 300 || !RETURN_URL_STARTS.some((start) => returnUrl.startsWith(start))) {
      return json({ error: "The app sent a return address RALE doesn't recognise." }, 400);
    }
    const accountId = saved?.stripe_account_id ?? (await createAccount(sellerId, auth.user.email));
    const link = await stripe.accountLinks.create({
      account: accountId,
      type: "account_onboarding",
      refresh_url: `${returnUrl}payouts`,
      return_url: `${returnUrl}payouts`,
    });
    return json({ url: link.url });
  } catch (error) {
    console.error("Payout setup failed", sellerId, action, error);
    return json({ error: "Payouts aren't working right now. Try again." }, 502);
  }
});

// A Stripe Express account: Stripe collects and checks everything, and RALE only sends it money.
async function createAccount(sellerId: string, email: string | undefined): Promise<string> {
  const account = await stripe.accounts.create(
    {
      country: "GB",
      email,
      controller: {
        stripe_dashboard: { type: "express" },
        fees: { payer: "application" },
        losses: { payments: "application" },
        requirement_collection: "stripe",
      },
      capabilities: { transfers: { requested: true } },
      metadata: { seller_id: sellerId },
    },
    // No idempotency key: Stripe would replay a failure (such as Connect being off) for 24 hours. If two
    // requests race, save_payout_account keeps the first account and the other is never used.
  );
  const { data: accountId, error } = await admin.rpc("save_payout_account", {
    p_seller_id: sellerId,
    p_stripe_account_id: account.id,
  });
  if (error || typeof accountId !== "string") {
    throw error ?? new Error("Saving payout account returned nothing");
  }
  return accountId;
}
