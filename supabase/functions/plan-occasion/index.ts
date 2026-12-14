// D5: turns an occasion's name and what I'm looking for into a few search terms, saved on the occasion as looks_for.
// Needs the ANTHROPIC_API_KEY secret.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { describeOccasion, outputSchema, SYSTEM_PROMPT, toPlanRequest, toTerms } from "./plan.ts";

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = 20;
const FAILED = "Couldn't plan this occasion. Try again.";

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
    return json({ error: "Sign in to plan an occasion." }, 401);
  }
  const userId = auth.user.id;

  const plan = toPlanRequest(await request.json().catch(() => null));
  if (!plan) {
    return json({ error: "Say what you're looking for in 200 characters or fewer." }, 400);
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [runs, occasion] = await Promise.all([
    admin.from("occasion_plan_runs").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since),
    admin.from("occasions").select("name").eq("id", plan.occasionId).eq("user_id", userId).maybeSingle(),
  ]);
  if (runs.error || occasion.error) {
    console.error("Loading the occasion or run count failed", runs.error ?? occasion.error);
    return json({ error: FAILED }, 500);
  }
  if (!occasion.data) {
    return json({ error: "That occasion wasn't found." }, 404);
  }
  if ((runs.count ?? 0) >= DAILY_LIMIT) {
    return json({ error: `You can plan ${DAILY_LIMIT} occasions a day. Try again tomorrow.` }, 429);
  }

  let usage = { input_tokens: 0, output_tokens: 0 };
  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: outputSchema } },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: describeOccasion(occasion.data.name, plan.brief) }],
    });
    usage = response.usage;
    if (response.stop_reason !== "end_turn") {
      throw new Error(`Claude stopped early: ${response.stop_reason}`);
    }
    const answer = response.content.find((block) => block.type === "text");
    const terms = answer?.type === "text" ? toTerms(JSON.parse(answer.text)) : null;
    if (!terms) {
      throw new Error("Claude's answer wasn't in the expected shape");
    }
    const { error: saveError } = await admin
      .from("occasions")
      .update({ brief: plan.brief, looks_for: terms })
      .eq("id", plan.occasionId)
      .eq("user_id", userId);
    if (saveError) {
      throw new Error(`Saving the plan failed: ${saveError.message}`);
    }
    await recordRun(userId, "planned", usage, null);
    return json({ looksFor: terms });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("Planning an occasion failed", userId, message);
    await recordRun(userId, "failed", usage, message);
    return json({ error: FAILED }, 500);
  }
});

async function recordRun(userId: string, outcome: "planned" | "failed", usage: { input_tokens: number; output_tokens: number }, error: string | null) {
  const { error: insertError } = await admin.from("occasion_plan_runs").insert({
    user_id: userId,
    model: MODEL,
    outcome,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    error: error?.slice(0, 1000) ?? null,
  });
  if (insertError) {
    console.error("Recording the plan run failed", insertError);
  }
}
