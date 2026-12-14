import type { Database } from "@/lib/database.types";
import { failure } from "@/lib/drafts";
import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type TaxStatus = Database["public"]["Functions"]["my_tax_status"]["Returns"][number];
export type TaxIdKind = "nino" | "utr";
export type TaxDetails = {
  firstName: string;
  lastName: string;
  kind: TaxIdKind;
  taxId: string;
  address: string;
  town: string;
  postcode: string;
};

const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";

/** T6: the seller's sales this year, and whether RALE needs their tax details to report them to HMRC. */
export async function getTaxStatus(): Promise<Result<TaxStatus>> {
  const { data, error } = await supabase.rpc("my_tax_status");
  const status = data?.[0];
  if (error || !status) {
    console.error("Loading tax status failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: status };
}

export function needsTaxDetails(status: TaxStatus): boolean {
  return status.reached && !status.details_given;
}

export async function submitTaxDetails({ firstName, lastName, kind, taxId, address, town, postcode }: TaxDetails): Promise<Result<null>> {
  const { error } = await supabase.rpc("submit_tax_details", {
    p_first_name: firstName,
    p_last_name: lastName,
    p_kind: kind,
    p_tax_id: taxId,
    p_address: address,
    p_town: town,
    p_postcode: postcode,
  });
  return error ? failure("Saving tax details", error) : { ok: true, value: null };
}
