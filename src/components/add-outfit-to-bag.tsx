import { router } from "expo-router";
import { useState } from "react";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { addToBag } from "@/lib/bag";
import { formatPrice } from "@/lib/listings";

/** W9: puts every piece in an outfit that's still for sale into my bag, then opens the bag. */
export function AddOutfitToBag({ listingIds, totalPence }: { listingIds: string[]; totalPence: number }) {
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    for (const id of listingIds) {
      const result = await addToBag(id);
      if (!result.ok) {
        setBusy(false);
        return setError(result.message);
      }
    }
    setBusy(false);
    setAdded(true);
  }

  if (listingIds.length === 0) {
    return null;
  }
  return (
    <>
      {added ? (
        <Button label="Added to bag · view bag" variant="highlight" onPress={() => router.push("/bag")} />
      ) : (
        <Button label={`Add ${listingIds.length} to bag · ${formatPrice(totalPence)}`} onPress={add} busy={busy} />
      )}
      <FormError message={error} />
    </>
  );
}
