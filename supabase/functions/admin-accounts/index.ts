// T2, Admins only: ban an account permanently. The ban is recorded first (with the audit log entry), then the
// login is blocked. Running it again is safe, so a failed login block can simply be retried.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

// Web pages that may call this function. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAN_FOREVER = "876000h";
const TRY_AGAIN = "That didn't work. Try again.";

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

  const body: unknown = await request.json().catch(() => null);
  const userId = field(body, "user_id");
  const reason = field(body, "reason");
  if (field(body, "action") !== "ban" || typeof userId !== "string" || !UUID.test(userId)) {
    return json({ error: "Unknown request." }, 400);
  }
  if (typeof reason !== "string" || reason.trim().length === 0 || reason.length > 1000) {
    return json({ error: "Give a reason." }, 400);
  }

  const { error: recordError } = await admin.rpc("record_account_ban", { p_user_id: userId, p_admin_id: auth.user.id, p_reason: reason });
  if (recordError) {
    if (["42501", "22023", "P0002"].includes(recordError.code)) {
      return json({ error: recordError.message }, recordError.code === "42501" ? 403 : 409);
    }
    console.error("Recording ban failed", recordError);
    return json({ error: TRY_AGAIN }, 500);
  }

  const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
  if (banError) {
    console.error("Blocking login failed", userId, banError);
    return json({ error: "The ban is recorded, but the login wasn't blocked. Try again." }, 500);
  }
  return json({ banned: true });
});
