import type { Database } from "@/lib/database.types";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type PayoutSetup = "not_started" | "in_progress" | "ready";

type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
export type Payout = Pick<PayoutRow, "id" | "amount_pence" | "status" | "sent_at" | "created_at"> & {
  order: { order_number: string } | null;
};

const LOAD_ERROR = "We couldn't load your payouts. Check your connection and try again.";
const SETUP_ERROR = "Payouts aren't working right now. Try again.";

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

/** Asks Stripe how far my payout setup has got, and saves the answer. */
export async function refreshPayoutSetup(): Promise<Result<PayoutSetup>> {
  const { data, error } = await supabase.functions.invoke("payout-setup", { body: { action: "refresh" } });
  if (error) {
    console.error("Checking payout setup failed", error);
    return { ok: false, message: SETUP_ERROR };
  }
  if (field(data, "payouts_enabled") === true) {
    return { ok: true, value: "ready" };
  }
  return { ok: true, value: field(data, "has_account") === true ? "in_progress" : "not_started" };
}

/** A Stripe link to start or carry on setting up payouts. */
export async function startPayoutSetup(returnUrl: string): Promise<Result<string>> {
  const { data, error } = await supabase.functions.invoke("payout-setup", {
    body: { action: "start", return_url: returnUrl },
  });
  const url = field(data, "url");
  if (error || typeof url !== "string") {
    console.error("Starting payout setup failed", error ?? data);
    return { ok: false, message: SETUP_ERROR };
  }
  return { ok: true, value: url };
}

export async function getPayouts(sellerId: string): Promise<Result<Payout[]>> {
  const { data, error } = await supabase
    .from("payouts")
    .select("id, amount_pence, status, sent_at, created_at, order:orders (order_number)")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Loading payouts failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export function totalPence(payouts: Payout[], status: Payout["status"]): number {
  return payouts.filter((payout) => payout.status === status).reduce((sum, payout) => sum + payout.amount_pence, 0);
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** What I made each week, oldest first, ending with this week. Cancelled payouts don't count. */
export function weeklyEarnings(payouts: Payout[], now: Date, weeks = 8): number[] {
  const totals = new Array<number>(weeks).fill(0);
  for (const payout of payouts) {
    const weeksAgo = Math.floor((now.getTime() - new Date(payout.created_at).getTime()) / WEEK_MS);
    if (payout.status !== "cancelled" && weeksAgo >= 0 && weeksAgo < weeks) {
      totals[weeks - 1 - weeksAgo] += payout.amount_pence;
    }
  }
  return totals;
}

/** My payout setup as RALE last saved it. Quick, because it doesn't ask Stripe. */
export async function getSavedPayoutSetup(sellerId: string): Promise<Result<PayoutSetup>> {
  const { data, error } = await supabase.from("payout_accounts").select("payouts_enabled").eq("seller_id", sellerId).maybeSingle();
  if (error) {
    console.error("Loading payout setup failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  if (!data) {
    return { ok: true, value: "not_started" };
  }
  return { ok: true, value: data.payouts_enabled ? "ready" : "in_progress" };
}
