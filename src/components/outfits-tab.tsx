import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { FormError } from "@/components/form-error";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { ALL_COVERS, OccasionTiles } from "@/components/occasion-tiles";
import { OutfitBuilder } from "@/components/outfit-builder";
import { OutfitSuggestions } from "@/components/outfit-suggestions";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice, NO_FILTERS, type Result } from "@/lib/listings";
import { createPlannedOccasion, getOccasionCovers, getOccasions, type Occasion } from "@/lib/occasions";
import { getOutfitChoices, type OutfitChoices } from "@/lib/outfit-choices";
import { deleteOutfit, forSale, getOutfits, type Outfit, type OutfitPiece } from "@/lib/outfits";

/**
 * W9: Wardrobe → Outfits, as in the prototype: suggestions, my saved outfits, then a board to make my own.
 * My Shop occasions sit on top, the same tiles as the Shop: choosing one shows its outfits, and saves new ones into it.
 * Only I can see them. Pieces still for sale can go straight into my bag.
 */
export function OutfitsTab({ userId }: { userId: string }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [choices, setChoices] = useState<OutfitChoices | null>(null);
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [occasionId, setOccasionId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getOutfits(), getOutfitChoices(userId), getOccasions()]).then(async ([loaded, choosable, mine]) => {
        if (!current) {
          return;
        }
        show(loaded);
        setChoices(choosable.ok ? choosable.value : { mine: [], shop: [] });
        const list = mine.ok ? mine.value : [];
        setOccasions(list);
        const failed = [choosable, mine].find((result) => !result.ok);
        if (failed && !failed.ok) {
          setError(failed.message);
        }
        const pictures = await getOccasionCovers([{ id: ALL_COVERS, name: "All", filters: NO_FILTERS, brief: "", looksFor: [] }, ...list]);
        if (current && pictures.ok) {
          setCovers(pictures.value);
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

  async function addOccasion(name: string, brief: string): Promise<Result<unknown>> {
    const result = await createPlannedOccasion(name, NO_FILTERS, brief);
    if (result.ok) {
      setOccasions((list) => [...list, result.value.occasion]);
      setOccasionId(result.value.occasion.id);
    }
    return result;
  }

  if (!outfits || !choices) {
    return <ActivityIndicator color={colors.ink} />;
  }
  const shown = occasionId === null ? outfits : outfits.filter((outfit) => outfit.occasionId === occasionId);
  return (
    <View style={styles.tab}>
      <OccasionTiles occasions={occasions} covers={covers} selectedId={occasionId} onSelect={setOccasionId} onAdd={() => setCreating(true)} />
      {occasionId === null ? <OutfitSuggestions onKept={() => getOutfits().then(show)} /> : null}
      <FormError message={error} />
      {shown.length > 0 ? (
        <Text accessibilityRole="header" style={styles.heading}>
          Your outfits
        </Text>
      ) : null}
      <View style={styles.cards}>
        {shown.map((outfit, index) => {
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
      <View style={[styles.make, shown.length > 0 && styles.makeAfterOutfits]}>
        <Text accessibilityRole="header" style={styles.heading}>
          Make your own
        </Text>
        <OutfitBuilder mine={choices.mine} shop={choices.shop} occasionId={occasionId} onSaved={() => getOutfits().then(show)} />
      </View>
      {creating ? (
        <OccasionNameDialog
          title="What’s the occasion?"
          initialName=""
          submitLabel="Create occasion"
          onSubmit={addOccasion}
          briefCategories={BRIEF_CATEGORIES}
          onClose={() => setCreating(false)}
        />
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
