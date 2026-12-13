import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getWardrobeValue, type WardrobeValue } from "@/lib/wardrobe";

const pieces = (count: number) => `${count} ${count === 1 ? "piece" : "pieces"}`;

function explain({ counted, leftOut }: WardrobeValue): string {
  return [
    counted > 0 ? `From what similar pieces sold for on RALE, for ${pieces(counted)}.` : null,
    leftOut > 0 ? `${pieces(leftOut)} left out, with no similar sales yet.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** W8: the Sell tab's estimate of what my wardrobe could sell for. Hidden until I've saved a wardrobe piece. */
export function WardrobeValueCard({ style }: { style?: object }) {
  const [value, setValue] = useState<WardrobeValue | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getWardrobeValue().then((result) => {
        if (current) {
          setValue(result.ok ? result.value : null);
          setError(result.ok ? null : result.message);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }
  if (!value || value.counted + value.leftOut === 0) {
    return null;
  }
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push("/wardrobe?tab=Pieces")} style={[styles.card, style]}>
      <Text style={styles.label}>Wardrobe value, estimated</Text>
      {value.counted > 0 ? (
        <Text style={styles.amount}>About {formatPrice(value.estimatePence)}</Text>
      ) : (
        <Text style={styles.text}>Not enough similar pieces have sold on RALE yet to estimate.</Text>
      )}
      <Text style={styles.text}>{explain(value)}</Text>
      <Text style={styles.link}>See my pieces</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  label: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  amount: { fontFamily: fonts.serifItalic, fontSize: 34, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  link: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  error: { fontFamily: fonts.body, fontSize: 13, color: colors.error },
});
