import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { deleteOutfit, forSale, getOutfits, type Outfit } from "@/lib/outfits";

/** W9: Wardrobe → Outfits. Only I can see them. Pieces still for sale can go straight into my bag. */
export function OutfitsTab() {
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getOutfits().then((result) => {
        if (current) {
          setOutfits(result.ok ? result.value : []);
          setError(result.ok ? null : result.message);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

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
    <View style={styles.list}>
      <FormError message={error} />
      {outfits.length === 0 && !error ? (
        <Text style={styles.empty}>
          Outfits you put together will appear here. Start from a piece in your wardrobe, or from a listing with Create an outfit.
        </Text>
      ) : null}
      {outfits.map((outfit, index) => {
        const buyable = forSale(outfit.pieces);
        return (
          <View key={outfit.id} accessibilityLabel={`Outfit ${index + 1}`} style={styles.outfit}>
            <View style={styles.pieces}>
              {outfit.pieces.map((piece) => (
                <View key={piece.id} style={styles.piece}>
                  {piece.photoUrl ? (
                    <Image accessibilityLabel={piece.name} source={piece.photoUrl} contentFit="cover" style={styles.photo} />
                  ) : (
                    <View accessibilityLabel={piece.name} style={styles.photo} />
                  )}
                  {piece.kind === "listing" && !piece.forSale ? <Text style={styles.gone}>Sold</Text> : null}
                </View>
              ))}
            </View>
            <AddOutfitToBag listingIds={buyable.ids} totalPence={buyable.totalPence} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete outfit ${index + 1}`} onPress={() => remove(outfit.id)}>
              <Text style={styles.delete}>Delete outfit</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  empty: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  outfit: { gap: 10, padding: 12, borderRadius: radius.card, backgroundColor: colors.surface },
  pieces: { flexDirection: "row", gap: 8 },
  piece: { flex: 1, gap: 4 },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.card, backgroundColor: colors.placeholder },
  gone: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  delete: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
});
