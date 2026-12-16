import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { Grid } from "@/components/grid";
import { EXAMPLE_WARDROBE } from "@/constants/examples";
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

type Props = { userId: string; inDemand: string[]; isWide: boolean };

/**
 * W8, as the prototype's sage "Your wardrobe is worth" band: the estimate of what my wardrobe could sell for, and my pieces,
 * marked High demand when their category is in demand now. Before I've filmed my wardrobe it shows faded examples instead.
 */
export function WardrobeValueCard({ userId, inDemand, isWide }: Props) {
  const [value, setValue] = useState<WardrobeValue | null>(null);
  const [saved, setSaved] = useState<WardrobePiece[]>([]);
  const [error, setError] = useState<string | null>(null);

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

  const columns = isWide ? 6 : 3;
  const isEmpty = !value || value.counted + value.leftOut === 0;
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
          {!error && isEmpty ? <Text style={styles.text}>Film your wardrobe to see what it’s worth.</Text> : null}
        </View>
        <View style={styles.links}>
          {saved.length > 0 ? (
            <View style={styles.pill}>
              <Text style={styles.pillText}>{pieces(saved.length)} in your wardrobe</Text>
            </View>
          ) : null}
          <Pressable accessibilityRole="link" onPress={openPieces}>
            <Text style={styles.link}>{isEmpty ? "Film your wardrobe" : "See all"}</Text>
          </Pressable>
        </View>
      </View>
      <Grid columns={columns} gap={14} rowGap={14}>
        {saved.length > 0
          ? saved.slice(0, columns).map((piece) => (
              <Pressable key={piece.id} accessibilityRole="link" accessibilityLabel={piece.category ?? "Wardrobe piece"} onPress={openPieces}>
                <View style={styles.photo}>
                  {piece.frontPhotoUrl ? <Image source={piece.frontPhotoUrl} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
                  {piece.category && inDemand.includes(piece.category) ? (
                    <View style={styles.demand}>
                      <Text style={styles.demandText}>High demand</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            ))
          : EXAMPLE_WARDROBE.slice(0, columns).map((example) => (
              <View key={example.title} style={[styles.photo, { opacity: EXAMPLE_OPACITY }]}>
                <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} />
                <ExampleTag />
              </View>
            ))}
      </Grid>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { gap: 18, marginTop: 32, padding: 18, borderRadius: 18, backgroundColor: colors.sage },
  bandWide: { marginTop: 44, padding: 24 },
  top: { gap: 12 },
  topWide: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  summary: { flexShrink: 1, gap: 6 },
  label: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  amount: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 48, lineHeight: 54, color: colors.ink },
  amountWide: { fontSize: 84, lineHeight: 90 },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.ink },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface },
  pillText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  link: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  photo: { aspectRatio: 3 / 4, borderRadius: radius.photo, overflow: "hidden", backgroundColor: colors.placeholder },
  demand: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  demandText: { fontFamily: fonts.body, fontSize: 11, color: colors.ink },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.error },
});
