import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { getOutfitSuggestions, keepSuggestion, type OutfitSuggestion, suggestOutfits } from "@/lib/outfits";

/**
 * W9, as in the prototype: "Suggested for you", outfits the AI put together from my own pieces. Shows what's saved
 * straight away, and asks the server for new ones, which it only makes when mine are over a week old.
 */
export function OutfitSuggestions({ onKept }: { onKept: () => void }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [suggestions, setSuggestions] = useState<OutfitSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      const show = async () => {
        const result = await getOutfitSuggestions();
        if (current) {
          setSuggestions(result.ok ? result.value : []);
          setError(result.ok ? null : result.message);
        }
        return result.ok ? result.value.length : 0;
      };
      Promise.all([show(), suggestOutfits()]).then(([shown, made]) => {
        if (!current) {
          return;
        }
        if (made.ok && made.value > 0) {
          show();
        } else if (!made.ok && shown === 0) {
          setError(made.message);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  async function keep(suggestion: OutfitSuggestion) {
    setKeeping(suggestion.id);
    setError(null);
    const result = await keepSuggestion(suggestion);
    setKeeping(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSuggestions((now) => now.filter((item) => item.id !== suggestion.id));
    onKept();
  }

  if (suggestions.length === 0 && !error) {
    return null;
  }
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Suggested for you
      </Text>
      <FormError message={error} />
      <View style={styles.cards}>
        {suggestions.map((suggestion) => (
          <View key={suggestion.id} accessibilityLabel={`Suggested outfit for ${suggestion.title}`} style={[styles.card, isWide && styles.cardWide]}>
            <View style={styles.pieces}>
              {suggestion.pieces.map((piece) => (
                <View key={piece.id} style={styles.piece}>
                  {piece.photoUrl ? <Image accessibilityLabel={piece.name} source={piece.photoUrl} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
                  <Text style={styles.tag}>Yours</Text>
                </View>
              ))}
            </View>
            <View style={styles.foot}>
              <Text style={styles.title}>{suggestion.title}</Text>
              <Text style={styles.description}>{suggestion.description}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Save ${suggestion.title} to my outfits`}
              accessibilityState={{ busy: keeping === suggestion.id }}
              disabled={keeping !== null}
              onPress={() => keep(suggestion)}
              style={styles.keep}
            >
              <Text style={styles.keepLabel}>Save to my outfits</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, marginBottom: 16 },
  heading: { fontFamily: fonts.body, fontSize: 16, textTransform: "uppercase", color: colors.ink },
  cards: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 16 },
  card: { width: "100%", gap: 10, padding: 10, borderRadius: 16, backgroundColor: colors.surface },
  cardWide: { width: 300 },
  pieces: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  piece: { width: "48.5%", aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden", backgroundColor: colors.placeholder },
  tag: {
    position: "absolute",
    left: 8,
    bottom: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: "rgba(245,242,236,0.92)",
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
  },
  foot: { gap: 4, marginHorizontal: 4, marginTop: 2 },
  title: { fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 23, color: colors.ink },
  description: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  keep: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center", marginHorizontal: 4, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.ink },
  keepLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.background },
});
