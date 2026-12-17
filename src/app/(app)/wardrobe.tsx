import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CreatorPosts } from "@/components/creator-posts";
import { CreatorsTab } from "@/components/creators-tab";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { ListingGrid } from "@/components/listing-grid";
import { FittingInvite } from "@/components/fitting-invite";
import { PageHeader } from "@/components/page-header";
import { OutfitsTab } from "@/components/outfits-tab";
import { PillTab } from "@/components/pill-tab";
import { ReferencesTab } from "@/components/references-tab";
import { BackToRules, RulesTab } from "@/components/rules-tab";
import { UploadActions } from "@/components/upload-actions";
import { WardrobePieces } from "@/components/wardrobe-pieces";
import { colors, fonts, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { getFollowing } from "@/lib/follows";
import type { ListingSummary } from "@/lib/listings";
import { getReferenceCards, type Reference } from "@/lib/references";
import { getSavedListings, useSavedIds } from "@/lib/saved";
import type { RuleGroup } from "@/lib/rules";
import { useSession } from "@/lib/session";
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

const TABS = ["Rules", "Pieces", "Outfits", "References", "Uploads", "Creators"] as const;
type Tab = (typeof TABS)[number] | "Saved";

type Loaded = { listings: ListingSummary[]; references: Reference[]; pieces: WardrobePiece[]; creators: Creator[] };
type State = { status: "loading" } | { status: "error"; message: string } | ({ status: "loaded" } & Loaded);

/** W3: the Wardrobe, with the prototype's tabs. Pieces you've saved to buy sit behind a link under Pieces. */
export default function Wardrobe() {
  const userId = useSession().session?.user.id;
  const opened = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(opened === "Saved" ? "Saved" : (TABS.find((name) => name === opened) ?? "Rules"));
  const [openGroup, setOpenGroup] = useState<RuleGroup | null>(null);
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [state, setState] = useState<State>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      Promise.all([getSavedListings(userId), getReferenceCards(userId), getWardrobePieces(userId), getFollowing(userId)]).then(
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

  function chooseTab(name: Tab) {
    setTab(name);
    setOpenGroup(null);
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        {userId ? <FittingInvite /> : null}
        <View style={styles.titleBlock}>
          <Pressable accessibilityRole="button" accessibilityLabel="Purchases" onPress={() => router.push("/purchases")} style={styles.purchases}>
            <Icon name="shop" size={16} color={colors.surface} />
            <Text style={styles.purchasesLabel}>Purchases</Text>
          </Pressable>
          <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>
            {"My "}
            <Text style={[styles.titleItalic, isWide && styles.titleItalicWide]}>wardrobe</Text>
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={!isWide && styles.tabRowPhone}
          contentContainerStyle={[styles.tabs, !isWide && styles.tabsPhone]}
        >
          {tab === "Rules" && openGroup ? <BackToRules onPress={() => setOpenGroup(null)} /> : null}
          {TABS.map((name) => (
            <PillTab key={name} label={name} selected={tab === name} onPress={() => chooseTab(name)} />
          ))}
        </ScrollView>
        <FormError message={saveError} />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && userId ? (
          <>
            {tab === "Rules" ? <RulesTab userId={userId} open={openGroup} onOpen={setOpenGroup} photos={state.pieces.flatMap((piece) => (piece.status === "saved" && piece.frontPhotoUrl ? [piece.frontPhotoUrl] : []))} /> : null}
            {tab === "Pieces" ? <WardrobePieces userId={userId} pieces={state.pieces} onSaved={() => setTab("Saved")} /> : null}
            {tab === "Outfits" ? <OutfitsTab userId={userId} /> : null}
            {tab === "References" ? <ReferencesTab references={state.references} /> : null}
            {tab === "Uploads" ? (
              <>
                <UploadActions />
                <Text style={styles.note}>Your feed, in the order people see it.</Text>
                <CreatorPosts authorId={userId} isOwn />
              </>
            ) : null}
            {tab === "Creators" ? <CreatorsTab myId={userId} following={state.creators} /> : null}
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
  contentWide: { ...widePage, paddingTop: 32 },
  // Purchases sits on the right above the title. The tabs are one row that scrolls sideways, like Inspiration's filters.
  titleBlock: { gap: 8 },
  title: { fontFamily: fonts.body, fontSize: 28, lineHeight: 36, textTransform: "uppercase", color: colors.ink },
  titleWide: { fontSize: 44, lineHeight: 50 },
  titleItalic: { fontFamily: fonts.serifItalic, fontSize: 34, textTransform: "none" },
  titleItalicWide: { fontSize: 53 },
  tabs: { gap: 6 },
  tabRowPhone: { marginHorizontal: -16 },
  tabsPhone: { paddingHorizontal: 16 },
  purchases: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.cobalt,
  },
  purchasesLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.surface },
  section: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  note: { marginBottom: -8, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
