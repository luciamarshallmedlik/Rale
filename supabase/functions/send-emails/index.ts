// N1: runs every minute (a pg_cron job) and sends the queued emails through Resend. Each email is sent once: Resend
// is given the queue row's id as its idempotency key, so a retry after a timeout can't send a second copy. A failure
// is retried on the next run, up to 5 times. Needs the RESEND_API_KEY, EMAIL_FROM and CRON_SECRET secrets. Deployed
// with --no-verify-jwt: the cron secret is the check.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { composeEmail, type EmailInput, type EmailKind } from "./compose.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
const from = Deno.env.get("EMAIL_FROM") || "RALE <onboarding@resend.dev>";
const MAX_ATTEMPTS = 5;

type Queued = { id: string; user_id: string; kind: EmailKind; order_id: string; note: string | null; attempts: number };

function sameSecret(given: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(cronSecret);
  if (cronSecret.length === 0 || a.length !== b.length) {
    return false;
  }
  return a.every((byte, index) => byte === b[index]);
}

async function emailInput(queued: Queued): Promise<EmailInput> {
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "order_number, buyer_id, delivery_speed, delivery_name, delivery_address, delivery_town, delivery_postcode, items_pence, postage_pence, fee_pence, total_pence, arrives_on, confirm_by, items:order_items(title, price_pence)",
    )
    .eq("id", queued.order_id)
    .single();
  if (error) {
    throw new Error(`Loading the order failed: ${error.message}`);
  }
  const { data: dispute } = await admin.from("disputes").select("decision, partial_refund_pence").eq("order_id", queued.order_id).maybeSingle();
  const { data: payout } = await admin.from("payouts").select("amount_pence, deducted_pence").eq("order_id", queued.order_id).maybeSingle();
  const { buyer_id, ...details } = order;
  return {
    kind: queued.kind,
    role: queued.user_id === buyer_id ? "buyer" : "seller",
    order: details,
    note: queued.note,
    dispute,
    payout,
  };
}

async function send(queued: Queued): Promise<void> {
  const { data: user, error: userError } = await admin.auth.admin.getUserById(queued.user_id);
  if (userError || !user.user.email) {
    throw new Error(`No email address: ${userError?.message ?? "none on the account"}`);
  }
  const email = composeEmail(await emailInput(queued));
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": queued.id },
    body: JSON.stringify({ from, to: [user.user.email], subject: email.subject, text: email.text, html: email.html }),
  });
  if (!response.ok) {
    throw new Error(`Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
}

Deno.serve(async (request) => {
  if (!sameSecret(request.headers.get("x-cron-secret") ?? "")) {
    return new Response("Not allowed", { status: 401 });
  }

  const { data: queue, error } = await admin
    .from("email_outbox")
    .select("id, user_id, kind, order_id, note, attempts")
    .is("sent_at", null)
    .lt("attempts", MAX_ATTEMPTS)
    .order("created_at")
    .limit(50);
  if (error) {
    console.error("Loading the email queue failed", error);
    return new Response("Failed", { status: 500 });
  }

  let sent = 0;
  for (const queued of queue as Queued[]) {
    try {
      await send(queued);
      const { error: markError } = await admin.from("email_outbox").update({ sent_at: new Date().toISOString() }).eq("id", queued.id);
      if (markError) {
        console.error("Marking an email sent failed", queued.id, markError);
      }
      sent++;
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : String(sendError);
      console.error("Sending an email failed", queued.id, queued.kind, message);
      const { error: markError } = await admin
        .from("email_outbox")
        .update({ attempts: queued.attempts + 1, last_error: message.slice(0, 500) })
        .eq("id", queued.id);
      if (markError) {
        console.error("Recording an email failure failed", queued.id, markError);
      }
    }
  }
  return Response.json({ sent, failed: queue.length - sent });
});
