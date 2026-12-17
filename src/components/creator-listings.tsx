import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { FormError } from "@/components/form-error";
import { ListingGrid } from "@/components/listing-grid";
import { colors, fonts } from "@/constants/theme";
import { getListingsBy, type ListingSummary } from "@/lib/listings";
import { useSavedIds } from "@/lib/saved";

/** The For sale tab on a creator's page: their live listings, which I can save like any in the Shop. */
export function CreatorListings({ sellerId }: { sellerId: string }) {
  const [listings, setListings] = useState<ListingSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useEffect(() => {
    let current = true;
    getListingsBy(sellerId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setListings(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [sellerId]);

  if (error) {
    return <FormError message={error} />;
  }
  if (!listings) {
    return <ActivityIndicator color={colors.ink} />;
  }
  if (listings.length === 0) {
    return <Text style={styles.empty}>Nothing for sale yet</Text>;
  }
  return (
    <>
      <FormError message={saveError} />
      <ListingGrid listings={listings} savedIds={savedIds} onToggleSave={toggleSave} />
    </>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
});
