// A5 Delete my account: removes the person's data (kept records stay as "Deleted account"), their photos, and
// closes their login so the email address can be used again. The database refuses while anything is still open.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const PHOTO_BUCKETS = ["avatars", "listing-photos", "post-uploads", "post-media", "wardrobe-photos"];
// Long enough to mean never: a deleted login can't be used again.
const BAN_FOREVER = "876000h";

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

/** Removes every file in the person's folder of a bucket, a page at a time. */
async function removeFolder(bucket: string, userId: string): Promise<boolean> {
  for (;;) {
    const { data: files, error } = await admin.storage.from(bucket).list(userId, { limit: 100 });
    if (error) {
      console.error(`Listing ${bucket} files failed`, error);
      return false;
    }
    if (files.length === 0) {
      return true;
    }
    const { error: removeError } = await admin.storage.from(bucket).remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) {
      console.error(`Removing ${bucket} files failed`, removeError);
      return false;
    }
  }
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const failed = () => json({ error: "We couldn't delete your account. Try again." }, 500);

  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to continue." }, 401);
  }
  const userId = auth.user.id;
  const body: unknown = await request.json().catch(() => null);
  const action = typeof body === "object" && body !== null ? Reflect.get(body, "action") : undefined;
  if (action !== "delete") {
    return json({ error: "Unknown request." }, 400);
  }

  const { data: deleted, error } = await admin.rpc("delete_account_data", { p_user_id: userId });
  if (error) {
    console.error("Deleting account data failed", error);
    return failed();
  }
  if (!deleted) {
    return json({ error: "Something still has to finish before you can delete your account." }, 409);
  }

  for (const bucket of PHOTO_BUCKETS) {
    if (!(await removeFolder(bucket, userId))) {
      return failed();
    }
  }

  const { error: closeError } = await admin.auth.admin.updateUserById(userId, {
    email: `deleted.${userId}@deleted.invalid`,
    email_confirm: true,
    ban_duration: BAN_FOREVER,
    user_metadata: {},
  });
  if (closeError) {
    console.error("Closing login failed", closeError);
    return failed();
  }
  await admin.auth.admin.signOut(token, "global");
  return json({ deleted: true });
});
