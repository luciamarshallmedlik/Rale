import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** W4: the groups rules sit in, in the prototype's order. */
export const RULE_GROUPS = ["Colours", "Styles", "Fits", "Materials", "Patterns", "Occasions", "Nevers"] as const;
export type RuleGroup = (typeof RULE_GROUPS)[number];

/** `detail`: a sentence or two on how to wear it, from Claude. Rules I add myself have none. */
export type StyleRule = { id: string; group: RuleGroup; body: string; detail?: string | null; swatch: string | null; suggested: boolean };

export const MAX_RULE_LENGTH = 80;
const LOAD_ERROR = "We couldn't load your rules. Check your connection and try again.";
const SAVE_ERROR = "We couldn't save that. Check your connection and try again.";

type RuleRow = { id: string; category: string; body: string; detail?: string | null; swatch: string | null; status: string };

function toRule(row: RuleRow): StyleRule[] {
  const group = RULE_GROUPS.find((name) => name === row.category);
  return group ? [{ id: row.id, group, body: row.body, detail: row.detail ?? null, swatch: row.swatch, suggested: row.status === "suggested" }] : [];
}

export async function getRules(): Promise<Result<StyleRule[]>> {
  const { data, error } = await supabase.from("style_rules").select("id, category, body, detail, swatch, status").order("created_at");
  if (error) {
    console.error("Loading rules failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: data.flatMap(toRule),
  };
}

/** Asks the AI for new suggestions from my Fitting and wardrobe. They replace suggestions I haven't accepted. */
/** Shown when Claude finds nothing in my answers to base a rule on. */
export const NOTHING_TO_SUGGEST = "We couldn’t suggest any rules from your answers yet. Answer a few more questions in Your Fitting and try again.";

export async function suggestRules(): Promise<Result<number>> {
  const { data, error } = await supabase.functions.invoke("suggest-rules", { body: {} });
  if (error || typeof data?.suggested !== "number") {
    return functionError(error, data, "Suggesting rules", "We couldn't suggest rules. Try again.");
  }
  return { ok: true, value: data.suggested };
}

async function change(what: string, run: () => PromiseLike<{ error: { code: string; message: string } | null }>): Promise<Result<null>> {
  const { error } = await run();
  if (error) {
    console.error(`${what} failed`, error);
    return { ok: false, message: error.code === "54000" ? error.message : SAVE_ERROR };
  }
  return { ok: true, value: null };
}

export const acceptRule = (id: string) => change("Accepting a rule", () => supabase.from("style_rules").update({ status: "accepted" }).eq("id", id));
export const editRule = (id: string, body: string) => change("Editing a rule", () => supabase.from("style_rules").update({ body: body.trim() }).eq("id", id));
export const deleteRule = (id: string) => change("Deleting a rule", () => supabase.from("style_rules").delete().eq("id", id));
export const addRule = (group: RuleGroup, body: string) => change("Adding a rule", () => supabase.from("style_rules").insert({ category: group, body: body.trim() }));

/** W6: whether my accepted rules show on my profile. Off until I choose. */
export async function getRulesPublic(userId: string): Promise<Result<boolean>> {
  const { data, error } = await supabase.from("profiles").select("rules_public").eq("id", userId).single();
  if (error) {
    console.error("Loading rules privacy failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data.rules_public };
}

export const setRulesPublic = (userId: string, rulesPublic: boolean) =>
  change("Changing rules privacy", () => supabase.from("profiles").update({ rules_public: rulesPublic }).eq("id", userId));

/** Someone's accepted rules, if they've published them, for their profile. */
export async function getPublishedRules(ownerId: string): Promise<Result<StyleRule[]>> {
  const published = await getRulesPublic(ownerId);
  if (!published.ok || !published.value) {
    return published.ok ? { ok: true, value: [] } : published;
  }
  const { data, error } = await supabase
    .from("style_rules")
    .select("id, category, body, swatch, status")
    .eq("user_id", ownerId)
    .eq("status", "accepted")
    .order("created_at");
  if (error) {
    console.error("Loading published rules failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: data.flatMap(toRule),
  };
}
