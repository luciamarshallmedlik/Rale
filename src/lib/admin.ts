import { createContext, use } from "react";

import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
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
