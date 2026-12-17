import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { Button } from "@/components/button";
import { Grid } from "@/components/grid";
import { Icon } from "@/components/icon";
import { EXAMPLE_WARDROBE, EXAMPLE_WARDROBE_VALUE } from "@/constants/examples";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getWardrobePieces, getWardrobeValue, type WardrobePiece, type WardrobeValue } from "@/lib/wardrobe";

const pieces = (count: number) => `${count} ${count === 1 ? "piece" : "pieces"}`;

function explain({ counted, leftOut }: WardrobeValue): string {
  return [
    counted > 0 ? `From what similar pieces sold for on RALE, for ${pieces(counted)}.` : null,
    leftOut > 0 ? `${pieces(leftOut)} left out, with no similar sales yet.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

const openPieces = () => router.push("/wardrobe?tab=Pieces");

const WIDE_COLUMNS = 6;
// As in the prototype's phone Sell page: tiles a third of the band wide, in a row that scrolls sideways.
const BAND_EDGE = 32;
const PHONE_TILE_SHARE = 0.34;

type Props = { userId: string; inDemand: string[]; isWide: boolean };

/**
 * W8, as the prototype's sage "Your wardrobe is worth" band: the estimate of what my wardrobe could sell for, and my pieces,
 * marked High demand when their category is in demand now. Before I've filmed my wardrobe it shows faded examples instead.
 */
export function WardrobeValueCard({ userId, inDemand, isWide }: Props) {
  const [value, setValue] = useState<WardrobeValue | null>(null);
  const [saved, setSaved] = useState<WardrobePiece[]>([]);
  const [error, setError] = useState<string | null>(null);
  const windowWidth = useWindowDimensions().width;

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getWardrobeValue(), getWardrobePieces(userId)]).then(([valueResult, piecesResult]) => {
        if (!current) {
          return;
        }
        setValue(valueResult.ok ? valueResult.value : null);
        setSaved(piecesResult.ok ? piecesResult.value.filter((piece) => piece.status === "saved" && !piece.archived) : []);
        setError(valueResult.ok ? (piecesResult.ok ? null : piecesResult.message) : valueResult.message);
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  const isEmpty = !value || value.counted + value.leftOut === 0;
  const tileStyle = isWide ? undefined : { width: (windowWidth - BAND_EDGE) * PHONE_TILE_SHARE };
  const tiles =
    saved.length > 0
      ? saved.slice(0, isWide ? WIDE_COLUMNS : undefined).map((piece) => (
          <Pressable
            key={piece.id}
            accessibilityRole="link"
            accessibilityLabel={piece.category ?? "Wardrobe piece"}
            onPress={openPieces}
            style={tileStyle}
          >
            <View style={styles.photo}>
              {piece.frontPhotoUrl ? <Image source={piece.frontPhotoUrl} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
              {piece.category && inDemand.includes(piece.category) ? <HighDemand /> : null}
            </View>
          </Pressable>
        ))
      : EXAMPLE_WARDROBE.slice(0, isWide ? WIDE_COLUMNS : undefined).map((example) => (
          <View
            key={example.title}
            style={[tileStyle, { opacity: EXAMPLE_OPACITY }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.photo}>
              {example.photo ? <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
              {example.highDemand ? <HighDemand /> : null}
              <View style={styles.add}>
                <Icon name="plus" size={16} color={colors.surface} />
              </View>
            </View>
            <Text style={styles.price}>{example.price}</Text>
          </View>
        ));

  return (
    <View style={[styles.band, isWide && styles.bandWide]}>
      <View style={[styles.top, isWide && styles.topWide]}>
        <View style={styles.summary}>
          <Text style={styles.label}>Your wardrobe is worth</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!error && value && !isEmpty ? (
            <>
              {value.counted > 0 ? (
                <Text style={[styles.amount, isWide && styles.amountWide]}>About {formatPrice(value.estimatePence)}</Text>
              ) : (
                <Text style={styles.text}>Not enough similar pieces have sold on RALE yet to estimate.</Text>
              )}
              <Text style={styles.text}>{explain(value)}</Text>
            </>
          ) : null}
          {!error && isEmpty ? (
            <>
              <Text style={[styles.amount, isWide && styles.amountWide, { opacity: EXAMPLE_OPACITY }]}>{EXAMPLE_WARDROBE_VALUE}</Text>
              <View style={styles.film}>
                <Button label="Film your wardrobe to see what it’s worth" onPress={openPieces} />
              </View>
            </>
          ) : null}
        </View>
        {isEmpty ? null : (
          <View style={styles.links}>
            {saved.length > 0 ? (
              <View style={styles.pill}>
                <Text style={styles.pillText}>{pieces(saved.length)} in your wardrobe</Text>
              </View>
            ) : null}
            <Pressable accessibilityRole="link" onPress={openPieces}>
              <Text style={styles.link}>See all</Text>
            </Pressable>
          </View>
        )}
      </View>
      {saved.length === 0 ? (
        <View style={styles.corner}>
          <ExampleTag inline />
        </View>
      ) : null}
      {isWide ? (
        <Grid columns={WIDE_COLUMNS} gap={14} rowGap={14}>
          {tiles}
        </Grid>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowPhone} contentContainerStyle={styles.rowContent}>
          {tiles}
        </ScrollView>
      )}
    </View>
  );
}

function HighDemand() {
  return (
    <View style={styles.demand}>
      <Text style={styles.demandText}>High demand</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { gap: 16, marginTop: 28, padding: 16, borderRadius: 18, backgroundColor: colors.sage },
  bandWide: { marginTop: 44, padding: 24 },
  top: { gap: 14 },
  topWide: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  summary: { flexShrink: 1, gap: 6 },
  label: { marginBottom: 4, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  // Taller than the text, so iPhones don't cut off the top of the £.
  amount: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 56, lineHeight: 64, color: colors.ink },
  amountWide: { fontSize: 84, lineHeight: 90 },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.ink },
  film: { alignSelf: "flex-start", marginTop: 6 },
  corner: { position: "absolute", top: 16, right: 16 },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 },
  pill: { minHeight: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface },
  pillText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  link: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  photo: { aspectRatio: 3 / 4, borderRadius: radius.photo, overflow: "hidden", backgroundColor: colors.placeholder },
  rowPhone: { marginHorizontal: -16 },
  rowContent: { gap: 8, paddingHorizontal: 16 },
  price: { marginTop: 6, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  add: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  demand: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  demandText: { fontFamily: fonts.body, fontSize: 10, color: colors.ink },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.error },
});
