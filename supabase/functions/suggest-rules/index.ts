// W4: after Your Fitting, Claude suggests style rules from my answers and, if I filmed it, my wardrobe. They're saved
// as "Suggested" and replace earlier suggestions I haven't accepted. Needs the ANTHROPIC_API_KEY secret.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { describeAnswers, describeWardrobe, outputSchema, SYSTEM_PROMPT, toRules } from "./rules.ts";

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = 5;
const MAX_PIECES = 60;
const MAX_PHOTOS = 6;

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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
    return json({ error: "Sign in to get suggestions." }, 401);
  }
  const userId = auth.user.id;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("rule_suggestion_runs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if (countError) {
    console.error("Counting suggestion runs failed", countError);
    return json({ error: "Couldn't suggest rules. Try again." }, 500);
  }
  if ((count ?? 0) >= DAILY_LIMIT) {
    return json({ error: `You can ask for new suggestions ${DAILY_LIMIT} times a day. Try again tomorrow.` }, 429);
  }

  const [fitting, pieces] = await Promise.all([
    admin.from("fittings").select("answers").eq("user_id", userId).maybeSingle(),
    admin
      .from("wardrobe_pieces")
      .select("category, colours, fabric, pattern, front_photo_path")
      .eq("owner_id", userId)
      .eq("status", "saved")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(MAX_PIECES),
  ]);
  if (fitting.error || pieces.error) {
    console.error("Loading Your Fitting or wardrobe failed", fitting.error ?? pieces.error);
    return json({ error: "Couldn't suggest rules. Try again." }, 500);
  }
  if (!fitting.data) {
    return json({ error: "Take Your Fitting first, so we know what to suggest." }, 400);
  }

  const photoPaths = pieces.data.slice(0, MAX_PHOTOS).map((piece) => piece.front_photo_path);
  const signed = photoPaths.length > 0 ? await admin.storage.from("wardrobe-photos").createSignedUrls(photoPaths, 600) : { data: [], error: null };
  if (signed.error) {
    console.error("Linking wardrobe photos failed", signed.error);
  }
  const photos = (signed.data ?? []).flatMap((item) => (item.signedUrl ? [{ type: "image" as const, source: { type: "url" as const, url: item.signedUrl } }] : []));

  let usage = { input_tokens: 0, output_tokens: 0 };
  try {
    const answers = typeof fitting.data.answers === "object" && fitting.data.answers !== null && !Array.isArray(fitting.data.answers) ? fitting.data.answers : {};
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: outputSchema } },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: describeAnswers(answers) },
            { type: "text", text: describeWardrobe(pieces.data) },
            ...photos,
          ],
        },
      ],
    });
    usage = response.usage;
    if (response.stop_reason !== "end_turn") {
      throw new Error(`Claude stopped early: ${response.stop_reason}`);
    }
    const answer = response.content.find((block) => block.type === "text");
    const rules = answer?.type === "text" ? toRules(JSON.parse(answer.text)) : null;
    if (!rules) {
      throw new Error("Claude's answer wasn't in the expected shape");
    }

    const { error: clearError } = await admin.from("style_rules").delete().eq("user_id", userId).eq("source", "ai").eq("status", "suggested");
    if (clearError) {
      throw new Error(`Clearing old suggestions failed: ${clearError.message}`);
    }
    if (rules.length > 0) {
      const { error: insertError } = await admin
        .from("style_rules")
        .insert(rules.map((rule) => ({ ...rule, user_id: userId, status: "suggested", source: "ai" })));
      if (insertError) {
        throw new Error(`Saving suggestions failed: ${insertError.message}`);
      }
    }
    await recordRun(userId, "suggested", usage, null);
    return json({ suggested: rules.length });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("Suggesting rules failed", userId, message);
    await recordRun(userId, "failed", usage, message);
    return json({ error: "Couldn't suggest rules. Try again." }, 500);
  }
}

async function recordRun(userId: string, outcome: "suggested" | "failed", usage: { input_tokens: number; output_tokens: number }, error: string | null) {
  const { error: insertError } = await admin.from("rule_suggestion_runs").insert({
    user_id: userId,
    model: MODEL,
    outcome,
    input_tokens: usage.input_tokens,
    output_tokens: usage.output_tokens,
    error: error?.slice(0, 1000) ?? null,
  });
  if (insertError) {
    console.error("Recording the suggestion run failed", insertError);
  }
}
