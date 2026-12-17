import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { FormError } from "@/components/form-error";
import { OutfitBuilder } from "@/components/outfit-builder";
import { OutfitSuggestions } from "@/components/outfit-suggestions";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice, type Result } from "@/lib/listings";
import { getOutfitChoices, type OutfitChoices } from "@/lib/outfit-choices";
import { deleteOutfit, forSale, getOutfits, type Outfit, type OutfitPiece } from "@/lib/outfits";

/**
 * W9: Wardrobe → Outfits, as in the prototype: suggestions, my saved outfits, then a board to make my own.
 * Only I can see them. Pieces still for sale can go straight into my bag.
 */
export function OutfitsTab({ userId }: { userId: string }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [choices, setChoices] = useState<OutfitChoices | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getOutfits(), getOutfitChoices(userId)]).then(([loaded, choosable]) => {
        if (!current) {
          return;
        }
        show(loaded);
        setChoices(choosable.ok ? choosable.value : { mine: [], shop: [] });
        if (!choosable.ok) {
          setError(choosable.message);
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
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

  if (!outfits || !choices) {
    return <ActivityIndicator color={colors.ink} />;
  }
  return (
    <View style={styles.tab}>
      <OutfitSuggestions onKept={() => getOutfits().then(show)} />
      <FormError message={error} />
      {outfits.length > 0 ? (
        <Text accessibilityRole="header" style={styles.heading}>
          Your outfits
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
      <View style={[styles.make, outfits.length > 0 && styles.makeAfterOutfits]}>
        <Text accessibilityRole="header" style={styles.heading}>
          Make your own
        </Text>
        <OutfitBuilder mine={choices.mine} shop={choices.shop} onSaved={() => getOutfits().then(show)} />
      </View>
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
  // The prototype's section headings: small capitals.
  heading: { fontFamily: fonts.body, fontSize: 16, textTransform: "uppercase", color: colors.ink },
  cards: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 16 },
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
  name: { fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 23, color: colors.ink },
  names: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  deleteRow: { marginHorizontal: 4 },
  delete: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
  make: { gap: 12 },
  makeAfterOutfits: { marginTop: 16 },
});
