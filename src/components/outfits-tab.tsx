import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { FormError } from "@/components/form-error";
import { OutfitSuggestions } from "@/components/outfit-suggestions";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice, type Result } from "@/lib/listings";
import { deleteOutfit, forSale, getOutfits, type Outfit, type OutfitPiece } from "@/lib/outfits";

/** W9: Wardrobe → Outfits. Only I can see them. Pieces still for sale can go straight into my bag. */
export function OutfitsTab({ onChoosePiece }: { onChoosePiece?: () => void }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getOutfits().then((result) => {
        if (current) {
          show(result);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  function show(result: Result<Outfit[]>) {
    setOutfits(result.ok ? result.value : []);
    setError(result.ok ? null : result.message);
  }

  async function remove(id: string) {
    setError(null);
    const result = await deleteOutfit(id);
    if (result.ok) {
      setOutfits((current) => current?.filter((outfit) => outfit.id !== id) ?? null);
    } else {
      setError(result.message);
    }
  }

  if (!outfits) {
    return <ActivityIndicator color={colors.ink} />;
  }
  return (
    <View style={styles.tab}>
      <OutfitSuggestions onKept={() => getOutfits().then(show)} />
      <Text accessibilityRole="header" style={styles.heading}>
        Your outfits
      </Text>
      <FormError message={error} />
      {outfits.length === 0 && !error ? (
        <Text style={styles.empty}>
          Outfits you put together will appear here. Start from a piece in your wardrobe, or from a listing with Create an outfit.
        </Text>
      ) : null}
      <View style={styles.cards}>
        {outfits.map((outfit, index) => {
          const buyable = forSale(outfit.pieces);
          return (
            <View key={outfit.id} accessibilityLabel={`Outfit ${index + 1}`} style={[styles.outfit, isWide && styles.outfitWide]}>
              <View style={styles.pieces}>
                {outfit.pieces.map((piece) => (
                  <View key={piece.id} style={styles.piece}>
                    {piece.photoUrl ? (
                      <Image accessibilityLabel={piece.name} source={piece.photoUrl} contentFit="cover" style={StyleSheet.absoluteFill} />
                    ) : (
                      <View accessibilityLabel={piece.name} />
                    )}
                    <Text style={styles.tag}>{pieceTag(piece)}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.foot}>
                <Text style={styles.name}>Outfit {index + 1}</Text>
                <Text style={styles.names} numberOfLines={2}>
                  {outfit.pieces.map((piece) => piece.name).join(" with ")}
                </Text>
              </View>
              <AddOutfitToBag listingIds={buyable.ids} totalPence={buyable.totalPence} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete outfit ${index + 1}`} onPress={() => remove(outfit.id)} style={styles.deleteRow}>
                <Text style={styles.delete}>Delete outfit</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {onChoosePiece ? (
        <View style={styles.make}>
          <Text accessibilityRole="header" style={styles.heading}>
            Make your own
          </Text>
          <Text style={styles.empty}>Pick a piece from your wardrobe, then add up to 3 more of yours or from Shop.</Text>
          <Pressable accessibilityRole="button" onPress={onChoosePiece} style={styles.makeButton}>
            <Text style={styles.makeLabel}>Choose a piece</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function pieceTag(piece: OutfitPiece): string {
  if (piece.kind === "mine") {
    return "Yours";
  }
  if (!piece.forSale) {
    return "Sold";
  }
  return piece.pricePence === null ? "Shop" : formatPrice(piece.pricePence);
}

const styles = StyleSheet.create({
  tab: { gap: 12 },
  heading: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  cards: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 32 },
  outfit: { width: "100%", gap: 10, padding: 10, borderRadius: 16, backgroundColor: colors.surface },
  outfitWide: { width: 238 },
  pieces: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  piece: { width: "48%", aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden", backgroundColor: colors.placeholder },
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
  foot: { gap: 4, marginHorizontal: 4 },
  name: { fontFamily: fonts.serifItalic, fontSize: 20, lineHeight: 21, color: colors.ink },
  names: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  deleteRow: { marginHorizontal: 4 },
  delete: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
  make: { gap: 12, marginTop: 32 },
  makeButton: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.ink },
  makeLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
});
