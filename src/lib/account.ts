import * as Linking from "expo-linking";

import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** A4: starts an email change. Supabase emails a link to confirm it; the email only changes once it's opened. */
export async function changeEmail(email: string): Promise<Result<null>> {
  const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: Linking.createURL("/account") });
  if (error) {
    if (error.code === "email_exists") {
      return { ok: false, message: "That email is already used by another RALE account." };
    }
    if (error.code === "validation_failed" || error.code === "email_address_invalid") {
      return { ok: false, message: "Enter a valid email address." };
    }
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { ok: false, message: "Too many emails sent. Wait a few minutes and try again." };
    }
    console.error("Changing email failed", error);
    return { ok: false, message: "We couldn't change your email. Try again." };
  }
  return { ok: true, value: null };
}
