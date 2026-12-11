// M1 Make an offer: buyers make offers, sellers accept, counter or decline, buyers answer counters.
// The rules (prices, 48 hour expiry, 24 hour hold, lowest offer) are checked in the database.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { OUTCOME_MESSAGES, readOfferRequest } from "./request.ts";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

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
    return json({ error: "Sign in to continue." }, 401);
  }

  const offer = readOfferRequest(await request.json().catch(() => null));
  if ("message" in offer) {
    return json({ error: offer.message }, 400);
  }

  if (offer.action === "make") {
    const { data, error } = await admin.rpc("make_offer", {
      p_listing_id: offer.listingId,
      p_buyer_id: auth.user.id,
      p_amount_pence: offer.amountPence,
    });
    const result = data?.[0];
    if (error || !result) {
      console.error("Making offer failed", error);
      return json({ error: "Offers aren't working right now. Try again." }, 500);
    }
    if (result.outcome !== "made") {
      return json({ error: OUTCOME_MESSAGES[result.outcome] ?? "That offer can't be made." }, 409);
    }
    return json({ offer_id: result.offer_id });
  }

  const { data: outcome, error } = await admin.rpc("answer_offer", {
    p_offer_id: offer.offerId,
    p_user_id: auth.user.id,
    p_action: offer.action,
    p_counter_pence: offer.action === "counter" ? offer.counterPence : null,
  });
  if (error || typeof outcome !== "string") {
    console.error("Answering offer failed", error);
    return json({ error: "Offers aren't working right now. Try again." }, 500);
  }
  if (outcome === "accepted" || outcome === "countered" || outcome === "declined") {
    return json({ outcome });
  }
  return json({ error: OUTCOME_MESSAGES[outcome] ?? "That offer can't be answered." }, 409);
});
