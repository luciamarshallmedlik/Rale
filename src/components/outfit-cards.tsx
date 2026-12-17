import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { forSale, type Outfit, type OutfitPiece } from "@/lib/outfits";

type Owner = { onDelete: (id: string) => void; onShare: (id: string, shared: boolean) => void };

/**
 * W9: outfits as cards of their pieces, with the pieces still for sale ready to add to the bag.
 * `owner` is given on my own Wardrobe, where I can share and delete them; a creator's page leaves it out.
 */
export function OutfitCards({ outfits, owner }: { outfits: Outfit[]; owner?: Owner }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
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
                  <Text style={styles.tag}>{pieceTag(piece, Boolean(owner))}</Text>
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
            {owner ? (
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${outfit.isPublic ? "Stop sharing" : "Share"} outfit ${index + 1}`}
                  onPress={() => owner.onShare(outfit.id, !outfit.isPublic)}
                >
                  <Text style={styles.action}>{outfit.isPublic ? "Shared on your page · Stop sharing" : "Share on your page"}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Delete outfit ${index + 1}`} onPress={() => owner.onDelete(outfit.id)}>
                  <Text style={styles.action}>Delete outfit</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function pieceTag(piece: OutfitPiece, isMine: boolean): string {
  if (piece.kind === "mine") {
    return isMine ? "Yours" : "Their wardrobe";
  }
  if (!piece.forSale) {
    return "Sold";
  }
  return piece.pricePence === null ? "Shop" : formatPrice(piece.pricePence);
}

const styles = StyleSheet.create({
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
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginHorizontal: 4 },
  action: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
});
