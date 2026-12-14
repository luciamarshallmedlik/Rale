import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type BrandVerificationRequest = Pick<
  Database["public"]["Tables"]["brand_verification_requests"]["Row"],
  "id" | "company_name" | "status" | "decision_reason" | "created_at"
>;

/** T4: my most recent verification request, if I've made one. */
export async function getMyBrandVerification(): Promise<Result<BrandVerificationRequest | null>> {
  const { data, error } = await supabase
    .from("brand_verification_requests")
    .select("id, company_name, status, decision_reason, created_at")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("Loading brand verification failed", error);
    return { ok: false, message: "Couldn't load your request. Try again." };
  }
  return { ok: true, value: data };
}

export async function requestBrandVerification(companyName: string, companyNumber: string, contactEmail: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("request_brand_verification", {
    p_company_name: companyName,
    p_company_number: companyNumber,
    p_contact_email: contactEmail,
  });
  return error ? failure("Requesting brand verification", error) : { ok: true, value: null };
}
