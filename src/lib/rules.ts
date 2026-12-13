import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** W4: the groups rules sit in, in the prototype's order. */
export const RULE_GROUPS = ["Colours", "Styles", "Fits", "Materials", "Patterns", "Occasions", "Nevers"] as const;
export type RuleGroup = (typeof RULE_GROUPS)[number];

export type StyleRule = { id: string; group: RuleGroup; body: string; swatch: string | null; suggested: boolean };

export const MAX_RULE_LENGTH = 80;
const LOAD_ERROR = "We couldn't load your rules. Check your connection and try again.";
const SAVE_ERROR = "We couldn't save that. Check your connection and try again.";

export async function getRules(): Promise<Result<StyleRule[]>> {
  const { data, error } = await supabase.from("style_rules").select("id, category, body, swatch, status").order("created_at");
  if (error) {
    console.error("Loading rules failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return {
    ok: true,
    value: data.flatMap((row) => {
      const group = RULE_GROUPS.find((name) => name === row.category);
      return group ? [{ id: row.id, group, body: row.body, swatch: row.swatch, suggested: row.status === "suggested" }] : [];
    }),
  };
}

/** Asks the AI for new suggestions from my Fitting and wardrobe. They replace suggestions I haven't accepted. */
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
