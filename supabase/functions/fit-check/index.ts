// W7: "Does this fit my wardrobe?" Claude judges a live listing against my accepted rules, for my everyday wardrobe
// or for one of my occasions. Needs the ANTHROPIC_API_KEY secret.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { describeRequest, outputSchema, SYSTEM_PROMPT, toChecks } from "./fit.ts";

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const FAILED = "We couldn't check this piece. Try again.";

const WEB_ORIGINS = ["http://localhost:8081"];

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

// The web app needs these headers on every reply, and an answer to the browser's OPTIONS check first.
Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const response = await handle(request);
  for (const [name, value] of Object.entries(cors)) {
    response.headers.set(name, value);
  }
  return response;
});

async function handle(request: Request): Promise<Response> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to check a piece." }, 401);
  }
  const userId = auth.user.id;

  const body: unknown = await request.json().catch(() => null);
  const field = (name: string) => (typeof body === "object" && body !== null && name in body ? Reflect.get(body, name) : null);
  const listingId = field("listing_id");
  const occasionId = field("occasion_id");
  if (typeof listingId !== "string" || !UUID.test(listingId) || (occasionId !== null && (typeof occasionId !== "string" || !UUID.test(occasionId)))) {
    return json({ error: "Choose a piece to check." }, 400);
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("fit_check_runs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if (countError) {
    console.error("Counting fit checks failed", countError);
    return json({ error: FAILED }, 500);
  }
  if ((count ?? 0) >= DAILY_LIMIT) {
    return json({ error: `You can check ${DAILY_LIMIT} pieces a day. Try again tomorrow.` }, 429);
  }

  const [rules, listing, occasion] = await Promise.all([
    admin.from("style_rules").select("category, body").eq("user_id", userId).eq("status", "accepted"),
    admin
      .from("listings")
      .select("title, category, colours, fabric, size, description, status, front_photo_path, brand:brands(name)")
      .eq("id", listingId)
      .maybeSingle(),
    occasionId ? admin.from("occasions").select("name").eq("id", occasionId).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (rules.error || listing.error || occasion.error) {
    console.error("Loading the fit check failed", rules.error ?? listing.error ?? occasion.error);
    return json({ error: FAILED }, 500);
  }
  if (rules.data.length === 0) {
    return json({ error: "Accept some rules first, so we know your style." }, 409);
  }
  if (!listing.data || !["live", "sold"].includes(listing.data.status)) {
    return json({ error: "This piece isn't available any more." }, 404);
  }
  if (occasionId && !occasion.data) {
    return json({ error: "That occasion has gone. Choose another." }, 404);
  }

  const facts = { ...listing.data, brand: listing.data.brand?.name ?? null };
  const photo = listing.data.front_photo_path ? admin.storage.from("listing-photos").getPublicUrl(listing.data.front_photo_path).data.publicUrl : null;
  let usage = { input_tokens: 0, output_tokens: 0 };
  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: outputSchema } },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            ...(photo ? [{ type: "image" as const, source: { type: "url" as const, url: photo } }] : []),
            { type: "text", text: describeRequest(rules.data, facts, occasion.data?.name ?? null) },
          ],
        },
      ],
    });
    usage = response.usage;
    if (response.stop_reason !== "end_turn") {
      throw new Error(`Claude stopped early: ${response.stop_reason}`);
    }
    const answer = response.content.find((block) => block.type === "text");
    const checks = answer?.type === "text" ? toChecks(JSON.parse(answer.text)) : null;
    if (!checks) {
      throw new Error("Claude's answer wasn't in the expected shape");
    }
    await recordRun(userId, listingId, "checked", usage, null);
    return json({ checks });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("Fit check failed", listingId, message);
    await recordRun(userId, listingId, "failed", usage, message);
    return json({ error: FAILED }, 500);
  }
}

async function recordRun(userId: string, listingId: string, outcome: "checked" | "failed", usage: { input_tokens: number; output_tokens: number }, error: string | null) {
  const { error: insertError } = await admin.from("fit_check_runs").insert({
    user_id: userId,
    listing_id: listingId,
    model: MODEL,
    outcome,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    error: error?.slice(0, 1000) ?? null,
  });
  if (insertError) {
    console.error("Recording the fit check failed", insertError);
  }
}
