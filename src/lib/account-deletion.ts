import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

const BLOCKER_MESSAGES: Record<string, string> = {
  open_order: "You have an order that hasn't been delivered yet.",
  open_dispute: "You have a problem report that isn't settled yet.",
  open_return: "You have a return that isn't finished yet.",
  unpaid_payout: "You have a payout that hasn't been sent yet.",
  money_owed: "You owe postage from a dispute that hasn't come off a payout yet.",
};

/** A5: what has to finish before I can delete my account, in words. Empty when nothing is in the way. */
export async function getDeletionBlockers(): Promise<Result<string[]>> {
  const { data, error } = await supabase.rpc("my_account_deletion_blockers");
  if (error) {
    console.error("Checking account deletion failed", error);
    return { ok: false, message: "We couldn't check your account. Check your connection and try again." };
  }
  return { ok: true, value: data.map((key) => BLOCKER_MESSAGES[key] ?? "Something on your account hasn't finished yet.") };
}

/** Deletes my account. The server checks again that nothing is still open. */
export async function deleteMyAccount(): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("delete-account", { body: { action: "delete" } });
  return error ? functionError(error, data, "Deleting account", "We couldn't delete your account. Try again.") : { ok: true, value: null };
}
