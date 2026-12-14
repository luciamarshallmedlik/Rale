import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Button } from "@/components/button";
import { CreatorPosts } from "@/components/creator-posts";
import { CreatorRow } from "@/components/creator-row";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { ListingGrid } from "@/components/listing-grid";
import { PageHeader } from "@/components/page-header";
import { OutfitsTab } from "@/components/outfits-tab";
import { PillTab } from "@/components/pill-tab";
import { RulesTab } from "@/components/rules-tab";
import { WardrobePieces } from "@/components/wardrobe-pieces";
import { colors, fonts, radius, WIDE_PAGE_MARGIN, WIDE_SCREEN } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { getFollowing } from "@/lib/follows";
import type { ListingSummary } from "@/lib/listings";
import type { PostSummary } from "@/lib/posts";
import { getReferences } from "@/lib/references";
import { getSavedListings, useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

const TABS = ["Rules", "Pieces", "Outfits", "References", "Uploads", "Creators"] as const;
type Tab = (typeof TABS)[number] | "Saved";

type Loaded = { listings: ListingSummary[]; references: PostSummary[]; pieces: WardrobePiece[]; creators: Creator[] };
type State = { status: "loading" } | { status: "error"; message: string } | ({ status: "loaded" } & Loaded);

/** W3: the Wardrobe, with the prototype's tabs. Pieces you've saved to buy sit behind a link under Pieces. */
export default function Wardrobe() {
  const userId = useSession().session?.user.id;
  const opened = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((name) => name === opened) ?? "Pieces");
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [state, setState] = useState<State>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      Promise.all([getSavedListings(userId), getReferences(userId), getWardrobePieces(userId), getFollowing(userId)]).then(
        ([listings, references, pieces, creators]) => {
          if (!current) {
            return;
          }
          if (!listings.ok || !references.ok || !pieces.ok || !creators.ok) {
            const failed = [listings, references, pieces, creators].find((result) => !result.ok);
            setState({ status: "error", message: failed && !failed.ok ? failed.message : "" });
            return;
          }
          setState({ status: "loaded", listings: listings.value, references: references.value, pieces: pieces.value, creators: creators.value });
        },
      );
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        <Text accessibilityRole="header" style={styles.title}>
          {"My "}
          <Text style={styles.titleItalic}>wardrobe</Text>
        </Text>
        <View style={[styles.tabRow, !isWide && styles.tabRowPhone]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll} contentContainerStyle={styles.tabs}>
            {TABS.map((name) => (
              <PillTab key={name} label={name} selected={tab === name} onPress={() => setTab(name)} />
            ))}
          </ScrollView>
          <Pressable accessibilityRole="button" accessibilityLabel="Purchases" onPress={() => router.push("/purchases")} style={styles.purchases}>
            <Icon name="shop" size={16} color={colors.background} />
            <Text style={styles.purchasesLabel}>Purchases</Text>
          </Pressable>
        </View>
        <FormError message={saveError} />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && userId ? (
          <>
            {tab === "Rules" ? <RulesTab userId={userId} /> : null}
            {tab === "Pieces" ? <WardrobePieces userId={userId} pieces={state.pieces} onSaved={() => setTab("Saved")} /> : null}
            {tab === "Outfits" ? <OutfitsTab /> : null}
            {tab === "References" ? (
              state.references.length === 0 ? (
                <Text style={styles.empty}>Save posts that inspire you and they&apos;ll appear here</Text>
              ) : (
                <FeedGrid items={state.references.map((post) => ({ type: "post", post }))} savedIds={savedIds} onToggleSave={toggleSave} />
              )
            ) : null}
            {tab === "Uploads" ? (
              <>
                <Button label="New post" onPress={() => router.push("/new-post")} />
                <CreatorPosts authorId={userId} isOwn />
              </>
            ) : null}
            {tab === "Creators" ? (
              state.creators.length === 0 ? (
                <Text style={styles.empty}>Creators you follow will appear here</Text>
              ) : (
                <CreatorRow creators={state.creators} />
              )
            ) : null}
            {tab === "Saved" ? (
              <>
                <Text style={styles.section}>Saved</Text>
                {state.listings.length === 0 ? (
                  <Text style={styles.empty}>Nothing saved here yet</Text>
                ) : (
                  <ListingGrid listings={state.listings} savedIds={savedIds} onToggleSave={toggleSave} />
                )}
              </>
            ) : null}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 96 },
  contentWide: { paddingHorizontal: WIDE_PAGE_MARGIN, paddingTop: 32 },
  title: { fontFamily: fonts.body, fontSize: 44, lineHeight: 50, textTransform: "uppercase", color: colors.ink },
  titleItalic: { fontFamily: fonts.serifItalic, fontSize: 53, textTransform: "none" },
  tabRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  tabRowPhone: { flexDirection: "column-reverse", alignItems: "stretch" },
  tabScroll: { flexShrink: 1 },
  tabs: { gap: 6 },
  purchases: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  purchasesLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  section: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
});
