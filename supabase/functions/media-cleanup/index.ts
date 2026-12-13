// P1: runs every hour (a pg_cron job). Forgets uploads that were never posted within a day, then deletes the Mux
// files nobody needs any more: those of deleted posts and forgotten uploads. Safe to repeat; a file Mux no longer
// has counts as deleted. Needs the MUX_TOKEN_ID, MUX_TOKEN_SECRET and CRON_SECRET secrets. Deployed with
// --no-verify-jwt: the cron secret is the check.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
const muxAuth = `Basic ${btoa(`${Deno.env.get("MUX_TOKEN_ID") ?? ""}:${Deno.env.get("MUX_TOKEN_SECRET") ?? ""}`)}`;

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

  const { error: forgetError } = await admin.rpc("forget_unposted_media");
  if (forgetError) {
    console.error("Forgetting unposted uploads failed", forgetError);
  }

  const { data: queued, error } = await admin.from("mux_assets_to_delete").select("asset_id").order("queued_at").limit(100);
  if (error) {
    console.error("Loading Mux files to delete failed", error);
    return new Response("failed", { status: 500 });
  }
  let deleted = 0;
  for (const { asset_id } of queued) {
    const response = await fetch(`https://api.mux.com/video/v1/assets/${encodeURIComponent(asset_id)}`, {
      method: "DELETE",
      headers: { Authorization: muxAuth },
    });
    if (response.status !== 204 && response.status !== 404) {
      console.error("Deleting a Mux file failed", asset_id, response.status, await response.text());
      continue;
    }
    const { error: forgetQueued } = await admin.from("mux_assets_to_delete").delete().eq("asset_id", asset_id);
    if (forgetQueued) {
      console.error("Clearing a deleted Mux file failed", asset_id, forgetQueued);
    } else {
      deleted++;
    }
  }
  return new Response(JSON.stringify({ deleted }), { headers: { "Content-Type": "application/json" } });
});
