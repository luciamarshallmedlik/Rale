import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** W7: one rule group's answer to "Does this fit my wardrobe?" */
export type FitCheck = { group: string; verdict: "yes" | "maybe" | "no"; why: string };

const VERDICTS = ["yes", "maybe", "no"] as const;

function readChecks(data: unknown): FitCheck[] | null {
  const checks = typeof data === "object" && data !== null ? Reflect.get(data, "checks") : null;
  if (!Array.isArray(checks)) {
    return null;
  }
  return checks.flatMap((item: unknown) => {
    if (typeof item !== "object" || item === null) {
      return [];
    }
    const group = Reflect.get(item, "group");
    const verdict = VERDICTS.find((name) => name === Reflect.get(item, "verdict"));
    const why = Reflect.get(item, "why");
    return typeof group === "string" && verdict && typeof why === "string" ? [{ group, verdict, why }] : [];
  });
}

/** Checks a listing against my accepted rules, for my everyday wardrobe or (with an occasion) for one moment. */
export async function checkFit(listingId: string, occasionId: string | null): Promise<Result<FitCheck[]>> {
  const { data, error } = await supabase.functions.invoke("fit-check", { body: { listing_id: listingId, occasion_id: occasionId } });
  const checks = error ? null : readChecks(data);
  if (!checks) {
    return functionError(error, data, "Checking the fit", "We couldn't check this piece. Try again.");
  }
  return { ok: true, value: checks };
}
