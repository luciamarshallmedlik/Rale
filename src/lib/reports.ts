import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

type ReportReason = Database["public"]["Enums"]["report_reason"];
export type ReportKind = "listing" | "profile" | "post" | "comment";

/** T1: the reasons people can give, by what they're reporting. Messages have their own list in messages.ts. */
export const REPORT_REASONS_BY_KIND: Record<ReportKind, { value: ReportReason; label: string }[]> = {
  listing: [
    { value: "counterfeit", label: "Fake or counterfeit" },
    { value: "prohibited_item", label: "Not allowed on RALE" },
    { value: "spam_or_scam", label: "Spam or a scam" },
    { value: "something_else", label: "Something else" },
  ],
  post: [
    { value: "abusive", label: "Abusive or harassing" },
    { value: "prohibited_item", label: "Shows something not allowed on RALE" },
    { value: "counterfeit", label: "Promotes fakes" },
    { value: "spam_or_scam", label: "Spam or a scam" },
    { value: "something_else", label: "Something else" },
  ],
  comment: [
    { value: "abusive", label: "Abusive or harassing" },
    { value: "spam_or_scam", label: "Spam or a scam" },
    { value: "paying_outside_rale", label: "Asking to pay outside RALE" },
    { value: "something_else", label: "Something else" },
  ],
  profile: [
    { value: "abusive", label: "Abusive or harassing" },
    { value: "spam_or_scam", label: "Spam or a scam" },
    { value: "paying_outside_rale", label: "Asking to pay outside RALE" },
    { value: "something_else", label: "Something else" },
  ],
};

export async function reportContent(kind: ReportKind, targetId: string, reason: ReportReason, detail: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("report_content", { p_kind: kind, p_target_id: targetId, p_reason: reason, p_detail: detail });
  return error ? failure("Reporting", error) : { ok: true, value: null };
}
