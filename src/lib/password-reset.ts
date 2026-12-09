import * as Linking from "expo-linking";

import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

const TRY_AGAIN = "Something went wrong. Try again.";
const LINK_EXPIRED = "That link has expired or has already been used. Ask for a new one.";
const OTHER_DEVICE =
  "Open the link on the same phone or browser where you asked for it. If that isn't possible, ask for a new link here.";

export const MIN_PASSWORD_LENGTH = 10;
export const PASSWORD_HINT = `At least ${MIN_PASSWORD_LENGTH} characters. Three random words works well.`;

/**
 * Emails a link that opens /reset-password in this app. The link only works on this device,
 * which keeps a matching secret. Says nothing about whether the account exists.
 */
export async function sendResetLink(email: string): Promise<Result<null>> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: Linking.createURL("/reset-password"),
  });
  if (error) {
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { ok: false, message: "Too many emails sent. Wait a few minutes and try again." };
    }
    if (error.code === "validation_failed" || error.code === "email_address_invalid") {
      return { ok: false, message: "Enter a valid email address." };
    }
    console.error("Sending reset link failed", error);
    return { ok: false, message: TRY_AGAIN };
  }
  return { ok: true, value: null };
}

/** Supabase puts the one-time code, or the reason a link failed, after "?" or "#". */
function linkDetails(url: string): URLSearchParams {
  const query = url.split("#")[0].split("?")[1] ?? "";
  const fragment = url.split("#")[1] ?? "";
  return new URLSearchParams(`${query}&${fragment}`);
}

export function isResetLink(url: string | null): boolean {
  if (!url) {
    return false;
  }
  const details = linkDetails(url);
  return details.has("code") || details.has("error_code");
}

/** Signs the person in from the emailed link, so they can choose a new password. */
export async function startResetFromLink(url: string): Promise<Result<null>> {
  const details = linkDetails(url);
  const code = details.get("code");
  if (!code) {
    return { ok: false, message: LINK_EXPIRED };
  }
  // Supabase keeps this flow's secret under the id it added to the link. Pass it on, because
  // the address bar has already been cleared and phones have no address bar to read it from.
  const flowId = details.get("sb_flow_id");
  const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error) {
    if (error.code === "pkce_code_verifier_not_found") {
      return { ok: false, message: OTHER_DEVICE };
    }
    console.error("Opening reset link failed", error);
    return { ok: false, message: LINK_EXPIRED };
  }
  return { ok: true, value: null };
}

export function passwordProblem(password: string, repeated: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== repeated) {
    return "The two passwords don't match.";
  }
  return null;
}

export async function setNewPassword(password: string): Promise<Result<null>> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") {
      return { ok: false, message: "That's your current password. Choose a different one." };
    }
    if (error.code === "weak_password") {
      return { ok: false, message: error.message };
    }
    console.error("Setting new password failed", error);
    return { ok: false, message: TRY_AGAIN };
  }
  return { ok: true, value: null };
}

/** After a reset, every device logs in again with the new password, in case someone else was using the account. */
export async function signOutEverywhere(): Promise<Result<null>> {
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) {
    console.error("Signing out everywhere failed", error);
    return {
      ok: false,
      message: "Your password is changed, but we couldn't sign you out everywhere. Try again.",
    };
  }
  return { ok: true, value: null };
}
