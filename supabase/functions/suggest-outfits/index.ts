// W9: Claude suggests a few outfits from my saved wardrobe pieces, following my accepted style rules. They're kept for
// a week, so opening Outfits again costs nothing, and replace earlier suggestions. Needs the ANTHROPIC_API_KEY secret.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { describeRules, describeWardrobe, MIN_PIECES, outputSchema, SYSTEM_PROMPT, toOutfits } from "./outfits.ts";

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = 3;
const MAX_PIECES = 80;
const FRESH_FOR_MS = 7 * 24 * 60 * 60 * 1000;
const FAILED = "Couldn't suggest outfits. Try again.";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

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
    return json({ error: "Sign in to get outfit ideas." }, 401);
  }
  const userId = auth.user.id;

  const now = Date.now();
  const [latest, runs, pieces, rules] = await Promise.all([
    admin.from("outfit_suggestions").select("created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    admin
      .from("outfit_suggestion_runs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", new Date(now - 24 * 60 * 60 * 1000).toISOString()),
    admin
      .from("wardrobe_pieces")
      .select("id, category, colours, fabric, pattern")
      .eq("owner_id", userId)
      .eq("status", "saved")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(MAX_PIECES),
    admin.from("style_rules").select("category, body").eq("user_id", userId).eq("status", "accepted"),
  ]);
  if (latest.error || runs.error || pieces.error || rules.error) {
    console.error("Loading wardrobe for outfits failed", latest.error ?? runs.error ?? pieces.error ?? rules.error);
    return json({ error: FAILED }, 500);
  }
  if (latest.data && now - new Date(latest.data.created_at).getTime() < FRESH_FOR_MS) {
    return json({ suggested: 0, fresh: true });
  }
  if (pieces.data.length < MIN_PIECES) {
    return json({ suggested: 0, fresh: false });
  }
  if ((runs.count ?? 0) >= DAILY_LIMIT) {
    return json({ error: "We've suggested enough outfits for today. Try again tomorrow." }, 429);
  }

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
            { type: "text", text: describeWardrobe(pieces.data) },
            { type: "text", text: describeRules(rules.data) },
          ],
        },
      ],
    });
    usage = response.usage;
    if (response.stop_reason !== "end_turn") {
      throw new Error(`Claude stopped early: ${response.stop_reason}`);
    }
    const answer = response.content.find((block) => block.type === "text");
    const outfits = answer?.type === "text" ? toOutfits(JSON.parse(answer.text), pieces.data) : null;
    if (!outfits) {
      throw new Error("Claude's answer wasn't in the expected shape");
    }

    const { error: clearError } = await admin.from("outfit_suggestions").delete().eq("user_id", userId);
    if (clearError) {
      throw new Error(`Clearing old suggestions failed: ${clearError.message}`);
    }
    if (outfits.length > 0) {
      const { error: insertError } = await admin
        .from("outfit_suggestions")
        .insert(outfits.map((outfit, position) => ({ ...outfit, position, user_id: userId })));
      if (insertError) {
        throw new Error(`Saving suggestions failed: ${insertError.message}`);
      }
    }
    await recordRun(userId, "suggested", usage, null);
    return json({ suggested: outfits.length, fresh: false });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("Suggesting outfits failed", userId, message);
    await recordRun(userId, "failed", usage, message);
    return json({ error: FAILED }, 500);
  }
});

async function recordRun(userId: string, outcome: "suggested" | "failed", usage: { input_tokens: number; output_tokens: number }, error: string | null) {
  const { error: insertError } = await admin.from("outfit_suggestion_runs").insert({
    user_id: userId,
    model: MODEL,
    outcome,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    error: error?.slice(0, 1000) ?? null,
  });
  if (insertError) {
    console.error("Recording the outfit suggestion run failed", insertError);
  }
}
