// S3: turns one captured piece into a filled-in draft, using its two photos and what the seller said.
// The app calls this after each piece uploads, and again from the drafts screen for any piece still waiting.
// W2: given wardrobe_piece_id instead, fills in a filmed wardrobe piece's category, colours, fabric, pattern and brand.
// Needs the ANTHROPIC_API_KEY secret. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { type BrandOption, type DraftFields, type ListingOptions, outputSchema, sellerWords, systemPrompt, toDraftFields } from "./drafting.ts";
import { ownerWords, toWardrobeFields, type WardrobeFields, wardrobePrompt, wardrobeSchema } from "./wardrobe-drafting.ts";

const MODEL = "claude-opus-5-5";
const PHOTO_BUCKET = "listing-photos";
const WARDROBE_BUCKET = "wardrobe-photos";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });

type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number | null;
  cache_creation_input_tokens: number | null;
};

const json = (body: Record<string, string>, status = 200) =>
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
    return json({ error: "Sign in to draft listings." }, 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const pieceId = typeof body === "object" && body !== null && "wardrobe_piece_id" in body ? body.wardrobe_piece_id : null;
  if (pieceId !== null) {
    if (typeof pieceId !== "string" || !UUID.test(pieceId)) {
      return json({ error: "wardrobe_piece_id must be a piece's id." }, 400);
    }
    try {
      return json({ status: await draftWardrobePiece(pieceId, auth.user.id) });
    } catch {
      return json({ error: "Couldn't start drafting." }, 500);
    }
  }
  const listingId = typeof body === "object" && body !== null && "listing_id" in body ? body.listing_id : null;
  if (typeof listingId !== "string" || !UUID.test(listingId)) {
    return json({ error: "listing_id must be a draft's id." }, 400);
  }

  const { data: claimed, error: claimError } = await admin.rpc("claim_ai_drafting", {
    p_listing_id: listingId,
    p_seller_id: auth.user.id,
  });
  if (claimError) {
    console.error("Claiming draft failed", claimError);
    return json({ error: "Couldn't start drafting." }, 500);
  }
  if (!claimed) {
    return json({ status: "skipped" });
  }

  // Filled in as soon as Claude answers, so the cost is recorded even if a later step fails.
  const run: { usage: Usage | null } = { usage: null };
  try {
    const fields = await draft(listingId, run);
    const { error } = await admin.rpc("apply_ai_draft", {
      p_listing_id: listingId,
      p_title: fields.title,
      p_brand_id: fields.brand_id,
      p_category: fields.category,
      p_size: fields.size,
      p_colours: fields.colours,
      p_fabric: fields.fabric,
      p_condition: fields.condition,
      p_description: fields.description,
      p_price_pence: fields.price_pence,
    });
    if (error) {
      throw new Error(`Saving the AI draft failed: ${error.message}`);
    }
    await recordRun({ listing_id: listingId }, "drafted", run.usage, null);
    return json({ status: "drafted" });
  } catch (cause) {
    // S3: if drafting fails, the draft keeps its photos and every field is left for the seller to add.
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("AI drafting failed", listingId, message);
    const { error } = await admin.from("listings").update({ ai_status: "failed" }).eq("id", listingId).eq("ai_status", "drafting");
    if (error) {
      console.error("Marking draft as failed failed", error);
    }
    await recordRun({ listing_id: listingId }, "failed", run.usage, message);
    return json({ status: "failed" });
  }
}

async function draft(listingId: string, run: { usage: Usage | null }): Promise<DraftFields> {
  const [listing, transcript, options, brands] = await Promise.all([
    admin.from("listings").select("front_photo_path, back_photo_path").eq("id", listingId).single(),
    admin.from("listing_transcripts").select("transcript").eq("listing_id", listingId).maybeSingle(),
    admin.from("listing_options").select("kind, value").order("position"),
    admin.from("brands").select("id, name").order("name"),
  ]);
  if (listing.error || transcript.error || options.error || brands.error) {
    const failed = listing.error ?? transcript.error ?? options.error ?? brands.error;
    throw new Error(`Loading the draft failed: ${failed?.message}`);
  }
  const { front_photo_path: frontPath, back_photo_path: backPath } = listing.data;
  if (!frontPath || !backPath) {
    throw new Error("The draft has no photos");
  }

  const valuesOf = (kind: string) => options.data.filter((option) => option.kind === kind).map((option) => option.value);
  const lists: ListingOptions = {
    categories: valuesOf("category"),
    sizes: valuesOf("size"),
    colours: valuesOf("colour"),
    conditions: valuesOf("condition"),
  };
  const brandList: BrandOption[] = brands.data;
  const photo = (path: string) => admin.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // On a policy refusal, the API retries the same request on a suitable fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: outputSchema(lists, brandList) } },
    system: [{ type: "text", text: systemPrompt(lists, brandList), cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Front:" },
          { type: "image", source: { type: "url", url: photo(frontPath) } },
          { type: "text", text: "Back:" },
          { type: "image", source: { type: "url", url: photo(backPath) } },
          { type: "text", text: sellerWords(transcript.data?.transcript ?? "") },
        ],
      },
    ],
  });

  run.usage = response.usage;
  if (response.stop_reason !== "end_turn") {
    throw new Error(`Claude stopped early: ${response.stop_reason}`);
  }
  const answer = response.content.find((block) => block.type === "text");
  const fields = answer?.type === "text" ? toDraftFields(JSON.parse(answer.text), lists, brandList) : null;
  if (!fields) {
    throw new Error("Claude's answer wasn't in the expected shape");
  }
  return fields;
}

async function draftWardrobePiece(pieceId: string, ownerId: string): Promise<string> {
  const { data: claimed, error: claimError } = await admin.rpc("claim_wardrobe_drafting", { p_piece_id: pieceId, p_owner_id: ownerId });
  if (claimError) {
    console.error("Claiming wardrobe piece failed", claimError);
    throw claimError;
  }
  if (!claimed) {
    return "skipped";
  }
  const run: { usage: Usage | null } = { usage: null };
  try {
    const fields = await draftWardrobeFields(pieceId, run);
    const { error } = await admin.rpc("apply_wardrobe_draft", {
      p_piece_id: pieceId,
      p_category: fields.category ?? "",
      p_colours: fields.colours,
      p_fabric: fields.fabric ?? "",
      p_pattern: fields.pattern ?? "",
      p_brand_id: fields.brand_id ?? 0,
    });
    if (error) {
      throw new Error(`Saving the wardrobe draft failed: ${error.message}`);
    }
    await recordRun({ wardrobe_piece_id: pieceId }, "drafted", run.usage, null);
    return "drafted";
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("Wardrobe drafting failed", pieceId, message);
    const { error } = await admin.from("wardrobe_pieces").update({ ai_status: "failed" }).eq("id", pieceId).eq("ai_status", "drafting");
    if (error) {
      console.error("Marking wardrobe piece as failed failed", error);
    }
    await recordRun({ wardrobe_piece_id: pieceId }, "failed", run.usage, message);
    return "failed";
  }
}

async function draftWardrobeFields(pieceId: string, run: { usage: Usage | null }): Promise<WardrobeFields> {
  const [piece, options, brands] = await Promise.all([
    admin.from("wardrobe_pieces").select("front_photo_path, back_photo_path, transcript").eq("id", pieceId).single(),
    admin.from("listing_options").select("kind, value").in("kind", ["category", "colour"]).order("position"),
    admin.from("brands").select("id, name").eq("is_banned", false).order("name"),
  ]);
  if (piece.error || options.error || brands.error) {
    throw new Error(`Loading the wardrobe piece failed: ${(piece.error ?? options.error ?? brands.error)?.message}`);
  }
  const signed = await admin.storage.from(WARDROBE_BUCKET).createSignedUrls([piece.data.front_photo_path, piece.data.back_photo_path], 600);
  if (signed.error || signed.data.some((item) => !item.signedUrl)) {
    throw new Error(`Linking the wardrobe photos failed: ${signed.error?.message ?? "a photo is missing"}`);
  }
  const [front, back] = signed.data.map((item) => item.signedUrl ?? "");
  const lists = {
    categories: options.data.filter((option) => option.kind === "category").map((option) => option.value),
    colours: options.data.filter((option) => option.kind === "colour").map((option) => option.value),
  };
  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: wardrobeSchema(lists, brands.data) } },
    system: [{ type: "text", text: wardrobePrompt(lists, brands.data), cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Front:" },
          { type: "image", source: { type: "url", url: front } },
          { type: "text", text: "Back:" },
          { type: "image", source: { type: "url", url: back } },
          { type: "text", text: ownerWords(piece.data.transcript) },
        ],
      },
    ],
  });
  run.usage = response.usage;
  if (response.stop_reason !== "end_turn") {
    throw new Error(`Claude stopped early: ${response.stop_reason}`);
  }
  const answer = response.content.find((block) => block.type === "text");
  const fields = answer?.type === "text" ? toWardrobeFields(JSON.parse(answer.text), lists, brands.data) : null;
  if (!fields) {
    throw new Error("Claude's answer wasn't in the expected shape");
  }
  return fields;
}

async function recordRun(
  subject: { listing_id: string } | { wardrobe_piece_id: string },
  outcome: "drafted" | "failed",
  usage: Usage | null,
  error: string | null,
) {
  const { error: insertError } = await admin.from("ai_drafting_runs").insert({
    ...subject,
    model: MODEL,
    outcome,
    input_tokens: usage?.input_tokens ?? 0,
    output_tokens: usage?.output_tokens ?? 0,
    cache_read_input_tokens: usage?.cache_read_input_tokens ?? 0,
    cache_creation_input_tokens: usage?.cache_creation_input_tokens ?? 0,
    error: error?.slice(0, 1000) ?? null,
  });
  if (insertError) {
    console.error("Recording the AI drafting run failed", insertError);
  }
}
