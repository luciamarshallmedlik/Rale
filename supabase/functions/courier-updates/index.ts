// O4: the courier sends tracking updates here. Each is checked against the shared COURIER_WEBHOOK_SECRET
// (an HMAC signature of the body), recorded once, and moves the parcel on. Deployed with --no-verify-jwt:
// the signature is the check. Until M4 the courier is a stand-in, driven by scripts/courier-update.sh.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { readUpdate, signedBy } from "./update.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const secret = Deno.env.get("COURIER_WEBHOOK_SECRET") ?? "";

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Not allowed", { status: 405 });
  }
  const raw = await request.text();
  if (!(await signedBy(secret, raw, request.headers.get("x-courier-signature") ?? ""))) {
    return Response.json({ error: "Signature doesn't match." }, { status: 401 });
  }

  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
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
});
