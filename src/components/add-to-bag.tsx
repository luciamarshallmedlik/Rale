import { router } from "expo-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { addToBag, isInBag } from "@/lib/bag";

/** The listing page's main button. Once added it turns lime, and tapping it again opens the bag. */
export function AddToBag({ listingId }: { listingId: string }) {
  const [inBag, setInBag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    isInBag(listingId).then((result) => {
      if (current && result.ok) {
        setInBag(result.value);
      }
    });
    return () => {
      current = false;
    };
  }, [listingId]);

  async function add() {
    setBusy(true);
    setError(null);
    const result = await addToBag(listingId);
    setBusy(false);
    if (result.ok) {
      setInBag(true);
    } else {
      setError(result.message);
    }
  }

  return (
    <>
      {inBag ? (
        <Button label="Added to bag · view bag" variant="highlight" onPress={() => router.push("/bag")} />
      ) : (
        <Button label="Add to bag" onPress={add} busy={busy} />
      )}
      <FormError message={error} />
    </>
  );
}
