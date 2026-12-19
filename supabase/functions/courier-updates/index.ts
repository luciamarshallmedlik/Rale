// O4: couriers send tracking updates here. Deployed with --no-verify-jwt, because couriers don't sign in.
// - CitySprint (no x-courier-signature header): its messages aren't signed, so RALE only reads which booking
//   it's about, and then asks CitySprint's own tracking API what happened. A forged message can at most make
//   RALE look again. Each stage is recorded once, so a repeat has no extra effect.
// - The stand-in courier, driven by scripts/courier-update.sh: an HMAC signature of the body with the shared
//   COURIER_WEBHOOK_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { readStatusWebhook } from "../_shared/citysprint.ts";
import { citySprintConfigured } from "../_shared/citysprint-api.ts";
import { refreshTracking } from "../_shared/courier-bookings.ts";
import { readUpdate, signedBy } from "./update.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const secret = Deno.env.get("COURIER_WEBHOOK_SECRET") ?? "";

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Not allowed", { status: 405 });
  }
  const raw = await request.text();
  const signature = request.headers.get("x-courier-signature");
  return signature === null ? fromCitySprint(parse(raw)) : fromStandIn(raw, signature);
});

async function fromCitySprint(body: unknown): Promise<Response> {
  const message = readStatusWebhook(body);
  if ("message" in message) {
    return Response.json({ error: message.message }, { status: 400 });
  }
  if (!citySprintConfigured()) {
    console.error("A CitySprint status message arrived, but CitySprint's secrets aren't set", message.reference);
    return Response.json({ error: "Not ready for CitySprint." }, { status: 503 });
  }
  const { data: known, error } = await admin.rpc("is_citysprint_shipment", { p_courier_reference: message.reference });
  if (error) {
    console.error("Looking up a CitySprint booking failed", message.reference, error);
    return Response.json({ error: "Couldn't record that update." }, { status: 500 });
  }
  if (!known) {
    console.warn("CitySprint status message for a booking RALE doesn't know", message.reference);
    return Response.json({ outcome: "unknown" });
  }
  try {
    await refreshTracking(admin, message.reference);
  } catch (trackError) {
    // CitySprint doesn't retry, so process-deadlines catches up within 5 minutes.
    console.error("Checking CitySprint tracking failed", message.reference, trackError);
    return Response.json({ error: "Couldn't record that update." }, { status: 500 });
  }
  return Response.json({ outcome: "checked" });
}

async function fromStandIn(raw: string, signature: string): Promise<Response> {
  if (!(await signedBy(secret, raw, signature))) {
    return Response.json({ error: "Signature doesn't match." }, { status: 401 });
  }
  const body = parse(raw);
  if (body === null) {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const update = readUpdate(body, new Date());
  if ("message" in update) {
    return Response.json({ error: update.message }, { status: 400 });
  }

  const { data, error } = await admin.rpc("record_courier_event", {
    p_event_id: update.eventId,
    p_courier_reference: update.reference,
    p_stage: update.stage,
    p_occurred_at: update.occurredAt,
  });
  if (error) {
    console.error("Recording courier update failed", update, error);
    // A failure the courier should retry.
    return Response.json({ error: "Couldn't record that update." }, { status: 500 });
  }
  if (data === "unknown") {
    console.error("Courier update for a parcel RALE doesn't know", update.reference);
  }
  return Response.json({ outcome: data });
}
