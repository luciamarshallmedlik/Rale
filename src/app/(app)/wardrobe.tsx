import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { ListingGrid } from "@/components/listing-grid";
import { PageHeader } from "@/components/page-header";
import { FeedGrid } from "@/components/feed-grid";
import { colors, fonts, radius } from "@/constants/theme";
import type { ListingSummary } from "@/lib/listings";
import type { PostSummary } from "@/lib/posts";
import { getReferences } from "@/lib/references";
import { getSavedListings, useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type SavedState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; listings: ListingSummary[]; references: PostSummary[] };

/** For now the Wardrobe holds Saved pieces and References (P6); the wardrobe itself arrives with M3. */
export default function Wardrobe() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [saved, setSaved] = useState<SavedState>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      Promise.all([getSavedListings(userId), getReferences(userId)]).then(([listings, references]) => {
        if (!current) {
          return;
        }
        if (!listings.ok || !references.ok) {
          setSaved({ status: "error", message: !listings.ok ? listings.message : !references.ok ? references.message : "" });
          return;
        }
        setSaved({ status: "loaded", listings: listings.value, references: references.value });
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            Wardrobe
          </Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/purchases")} style={styles.purchases}>
            <Icon name="shop" size={16} color={colors.background} />
            <Text style={styles.purchasesLabel}>Purchases</Text>
          </Pressable>
        </View>
        <Text style={styles.section}>Saved</Text>
        <FormError message={saveError} />
        {saved.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {saved.status === "error" ? <FormError message={saved.message} /> : null}
        {saved.status === "loaded" && saved.listings.length === 0 ? (
          <Text style={styles.empty}>Nothing saved here yet</Text>
        ) : null}
        {saved.status === "loaded" && saved.listings.length > 0 ? (
          <ListingGrid listings={saved.listings} savedIds={savedIds} onToggleSave={toggleSave} />
        ) : null}
        {saved.status === "loaded" ? (
          <>
            <Text style={styles.section}>References</Text>
            {saved.references.length === 0 ? (
              <Text style={styles.empty}>Save posts that inspire you and they&apos;ll appear here</Text>
            ) : (
              <FeedGrid items={saved.references.map((post) => ({ type: "post", post }))} savedIds={savedIds} onToggleSave={toggleSave} />
            )}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  purchases: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  purchasesLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    color: colors.ink,
  },
  section: {
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
});
