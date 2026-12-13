import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { FilmWardrobe } from "@/components/film-wardrobe";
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
import { getWardrobePieces, type WardrobePiece } from "@/lib/wardrobe";

type SavedState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; listings: ListingSummary[]; references: PostSummary[]; pieces: WardrobePiece[] };

/** The Wardrobe holds my own pieces (W2), Saved pieces and References (P6). W3 adds the rest of the prototype's tabs. */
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
      Promise.all([getSavedListings(userId), getReferences(userId), getWardrobePieces()]).then(([listings, references, pieces]) => {
        if (!current) {
          return;
        }
        if (!listings.ok || !references.ok || !pieces.ok) {
          const failed = [listings, references, pieces].find((result) => !result.ok);
          setSaved({ status: "error", message: failed && !failed.ok ? failed.message : "" });
          return;
        }
        setSaved({ status: "loaded", listings: listings.value, references: references.value, pieces: pieces.value });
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
        {saved.status === "loaded" ? <MyPieces pieces={saved.pieces} /> : null}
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

/** W2: my own pieces, the ones waiting to be checked, and the camera to film more. */
function MyPieces({ pieces }: { pieces: WardrobePiece[] }) {
  const saved = pieces.filter((piece) => piece.status === "saved");
  const toCheck = pieces.length - saved.length;
  return (
    <>
      <Text style={styles.section}>Pieces</Text>
      {toCheck > 0 ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/wardrobe-drafts")} style={styles.toCheck}>
          <Text style={styles.toCheckText}>{toCheck === 1 ? "1 piece to check" : `${toCheck} pieces to check`}</Text>
        </Pressable>
      ) : null}
      {saved.length === 0 ? (
        <Text style={styles.empty}>Film your wardrobe and your pieces will appear here</Text>
      ) : (
        <View style={styles.pieces}>
          {saved.map((piece) => (
            <View key={piece.id} style={styles.piece}>
              {piece.frontPhotoUrl ? <Image source={{ uri: piece.frontPhotoUrl }} style={styles.piecePhoto} contentFit="cover" /> : <View style={styles.piecePhoto} />}
              <Text style={styles.pieceLabel} numberOfLines={1}>
                {piece.category}
              </Text>
            </View>
          ))}
        </View>
      )}
      <FilmWardrobe label={saved.length === 0 ? "Film your wardrobe" : "Film more pieces"} />
    </>
  );
}

const styles = StyleSheet.create({
  toCheck: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  toCheckText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  pieces: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  piece: {
    width: "31%",
    gap: 4,
  },
  piecePhoto: {
    width: "100%",
    aspectRatio: 4 / 5,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
  },
  pieceLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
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
