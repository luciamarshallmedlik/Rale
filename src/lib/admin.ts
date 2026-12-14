import { createContext, use } from "react";

import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { FeedWeights } from "@/lib/for-you";
import { functionError } from "@/lib/function-error";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type TeamRole = Database["public"]["Enums"]["team_role"];
export type TeamMember = Database["public"]["Functions"]["team_list"]["Returns"][number];
export type AuditEntry = Database["public"]["Functions"]["audit_log"]["Returns"][number];

const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** T2: the signed in person's team role, or null if they aren't on the RALE team. */
export async function getMyTeamRole(): Promise<Result<TeamRole | null>> {
  const { data, error } = await supabase.rpc("my_team_role");
  if (error) {
    console.error("Loading team role failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export const TeamRoleContext = createContext<TeamRole>("moderator");

export function useTeamRole(): TeamRole {
  return use(TeamRoleContext);
}

export async function getTeam(): Promise<Result<TeamMember[]>> {
  const { data, error } = await supabase.rpc("team_list");
  if (error) {
    console.error("Loading team failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function setTeamMember(username: string, role: TeamRole, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_team_member", { p_username: username.replace(/^@/, ""), p_role: role, p_reason: reason });
  return error ? failure("Changing team member", error) : { ok: true, value: null };
}

export async function removeTeamMember(userId: string, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("remove_team_member", { p_user_id: userId, p_reason: reason });
  return error ? failure("Removing team member", error) : { ok: true, value: null };
}

/** Admins only: the newest 100 actions, or the 100 before `before`. */
export async function getAuditLog(before?: number): Promise<Result<AuditEntry[]>> {
  const { data, error } = await supabase.rpc("audit_log", before === undefined ? {} : { p_before: before });
  if (error) {
    console.error("Loading audit log failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export type QueuedReport = Database["public"]["Functions"]["moderation_queue"]["Returns"][number];
export type RemovedItem = Database["public"]["Functions"]["moderation_removed"]["Returns"][number];
export type ReportDecision = "dismiss" | "remove" | "warn" | "suspend";

/** T1 and T2: open reports, oldest first. */
export async function getModerationQueue(): Promise<Result<QueuedReport[]>> {
  const { data, error } = await supabase.rpc("moderation_queue");
  if (error) {
    console.error("Loading moderation queue failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function decideReport(reportId: string, decision: ReportDecision, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("decide_report", { p_report_id: reportId, p_decision: decision, p_reason: reason });
  return error ? failure("Deciding report", error) : { ok: true, value: null };
}

/** Removed listings and suspended accounts, to restore. */
export async function getRemoved(): Promise<Result<RemovedItem[]>> {
  const { data, error } = await supabase.rpc("moderation_removed");
  if (error) {
    console.error("Loading removed content failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function restore(item: RemovedItem, reason: string): Promise<Result<null>> {
  const { error } =
    item.kind === "listing"
      ? await supabase.rpc("restore_listing", { p_listing_id: item.target_id, p_reason: reason })
      : await supabase.rpc("restore_account", { p_user_id: item.target_id, p_reason: reason });
  return error ? failure("Restoring", error) : { ok: true, value: null };
}

export type EscalatedDispute = Database["public"]["Functions"]["escalated_disputes"]["Returns"][number];
export type DisputeDecision = "full_refund" | "partial_refund" | "return_required" | "rejected";

/** R4, Admins only: escalated disputes waiting for a decision, oldest first. */
export async function getEscalatedDisputes(): Promise<Result<EscalatedDispute[]>> {
  const { data, error } = await supabase.rpc("escalated_disputes");
  if (error) {
    console.error("Loading escalated disputes failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Short lived links to a dispute's photos, by storage path. */
export async function getDisputePhotoLinks(orderId: string): Promise<Result<Record<string, string>>> {
  const { data, error } = await supabase.functions.invoke("admin-disputes", { body: { action: "photos", order_id: orderId } });
  const urls: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "urls") : undefined;
  if (error || typeof urls !== "object" || urls === null) {
    return functionError(error, data, "Loading dispute photos", LOAD_ERROR);
  }
  return { ok: true, value: Object.fromEntries(Object.entries(urls).filter((entry): entry is [string, string] => typeof entry[1] === "string")) };
}

export async function decideDispute(orderId: string, decision: DisputeDecision, reason: string, amountPence?: number): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("admin-disputes", {
    body: { action: "decide", order_id: orderId, decision, reason, amount_pence: amountPence ?? null },
  });
  return error ? functionError(error, data, "Deciding dispute", "That didn't work. Try again.") : { ok: true, value: null };
}

export type AdminBrand = Database["public"]["Functions"]["admin_brands"]["Returns"][number];

/** T3: brands matching a search, banned ones first. */
export async function getAdminBrands(search: string): Promise<Result<AdminBrand[]>> {
  const { data, error } = await supabase.rpc("admin_brands", { p_search: search });
  if (error) {
    console.error("Loading brands failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function setBrandBan(brandId: number, banned: boolean, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_brand_ban", { p_brand_id: brandId, p_banned: banned, p_reason: reason });
  return error ? failure(banned ? "Banning brand" : "Lifting brand ban", error) : { ok: true, value: null };
}

export type BrandVerificationRequestForReview = Database["public"]["Functions"]["brand_verification_queue"]["Returns"][number];

/** T4: brand verification requests waiting for a Moderator, oldest first. */
export async function getBrandVerificationQueue(): Promise<Result<BrandVerificationRequestForReview[]>> {
  const { data, error } = await supabase.rpc("brand_verification_queue");
  if (error) {
    console.error("Loading brand verification queue failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function decideBrandVerification(requestId: string, approve: boolean, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("decide_brand_verification", { p_request_id: requestId, p_approve: approve, p_reason: reason });
  return error ? failure("Deciding brand verification", error) : { ok: true, value: null };
}

export type TraderReview = Database["public"]["Functions"]["trader_review_queue"]["Returns"][number];
export type TraderReviewAction = "ask" | "make_business" | "clear";

/** T5: individual sellers flagged for listing a lot in a month. */
export async function getTraderReviews(): Promise<Result<TraderReview[]>> {
  const { data, error } = await supabase.rpc("trader_review_queue");
  if (error) {
    console.error("Loading trader reviews failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

export async function decideTraderReview(reviewId: string, action: TraderReviewAction, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("decide_trader_review", { p_review_id: reviewId, p_action: action, p_reason: reason });
  return error ? failure("Deciding trader review", error) : { ok: true, value: null };
}

export type HmrcReportRow = Database["public"]["Functions"]["hmrc_report"]["Returns"][number];

/** T6, Admins only: sellers over HMRC's threshold in a calendar year. Each export is in the audit log. */
export async function getHmrcReport(year: number): Promise<Result<HmrcReportRow[]>> {
  const { data, error } = await supabase.rpc("hmrc_report", { p_year: year });
  return error ? failure("Exporting HMRC report", error) : { ok: true, value: data };
}

const HMRC_COLUMNS: { heading: string; value: (row: HmrcReportRow) => string }[] = [
  { heading: "Username", value: (row) => row.username },
  { heading: "Legal first name", value: (row) => row.legal_first_name },
  { heading: "Legal last name", value: (row) => row.legal_last_name },
  { heading: "Profile name", value: (row) => row.display_name },
  { heading: "Date of birth", value: (row) => row.date_of_birth ?? "" },
  { heading: "Tax ID type", value: (row) => (row.tax_id_kind === "nino" ? "National Insurance number" : row.tax_id_kind === "utr" ? "UTR" : "") },
  { heading: "Tax ID", value: (row) => row.tax_id },
  { heading: "Address", value: (row) => row.address },
  { heading: "Town", value: (row) => row.town },
  { heading: "Postcode", value: (row) => row.postcode },
  { heading: "Stripe account", value: (row) => row.stripe_account_id },
  { heading: "Sales", value: (row) => String(row.sales) },
  { heading: "Sales total £", value: (row) => pounds(row.sales_pence) },
  { heading: "Jan to Mar £", value: (row) => pounds(row.q1_pence) },
  { heading: "Apr to Jun £", value: (row) => pounds(row.q2_pence) },
  { heading: "Jul to Sep £", value: (row) => pounds(row.q3_pence) },
  { heading: "Oct to Dec £", value: (row) => pounds(row.q4_pence) },
];

function pounds(pence: number): string {
  return (pence / 100).toFixed(2);
}

function csvCell(text: string): string {
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function hmrcReportCsv(rows: HmrcReportRow[]): string {
  const lines = [HMRC_COLUMNS.map((column) => column.heading), ...rows.map((row) => HMRC_COLUMNS.map((column) => column.value(row)))];
  return lines.map((cells) => cells.map(csvCell).join(",")).join("\n");
}

/** T2, Admins only: bans an account for good and blocks its login. */
export async function banAccount(userId: string, reason: string): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("admin-accounts", { body: { action: "ban", user_id: userId, reason } });
  return error ? functionError(error, data, "Banning account", "That didn't work. Try again.") : { ok: true, value: null };
}

/** P3: short lived links to a held post's photos, for reviewing it. */
export async function getHeldPostPhotos(reportId: string): Promise<Result<string[]>> {
  const { data, error } = await supabase.functions.invoke("posts", { body: { action: "held_photos", report_id: reportId } });
  const urls: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "urls") : undefined;
  if (error || !Array.isArray(urls)) {
    return functionError(error, data, "Loading held post photos", LOAD_ERROR);
  }
  return { ok: true, value: urls.filter((url): url is string => typeof url === "string") };
}

/** P3 and T2: publish or remove a post the automated check held. */
export async function reviewHeldPost(reportId: string, approve: boolean, reason: string): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("posts", { body: { action: "review", report_id: reportId, approve, reason } });
  return error ? functionError(error, data, "Reviewing held post", "That didn't work. Try again.") : { ok: true, value: null };
}

/** P7: Admins change the For you weights without an app release. Every change goes in the audit log. */
export async function setFeedWeights(weights: FeedWeights, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("set_feed_weights", {
    p_taste: weights.taste,
    p_following: weights.following,
    p_popularity: weights.popularity,
    p_recency: weights.recency,
    p_skip: weights.skip,
    p_half_life_hours: weights.recencyHalfLifeHours,
    p_reason: reason,
  });
  return error ? failure("Changing feed weights", error) : { ok: true, value: null };
}
