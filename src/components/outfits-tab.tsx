import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { ALL_COVERS, OccasionTiles } from "@/components/occasion-tiles";
import { OutfitBuilder } from "@/components/outfit-builder";
import { OutfitCards } from "@/components/outfit-cards";
import { OutfitSuggestions } from "@/components/outfit-suggestions";
import { colors, fonts } from "@/constants/theme";
import { NO_FILTERS, type Result } from "@/lib/listings";
import { createPlannedOccasion, getOccasionCovers, getOccasions, type Occasion } from "@/lib/occasions";
import { getOutfitChoices, type OutfitChoices } from "@/lib/outfit-choices";
import { deleteOutfit, getOutfits, type Outfit, setOutfitPublic } from "@/lib/outfits";

/**
 * W9: Wardrobe → Outfits, as in the prototype: suggestions, my saved outfits, then a board to make my own.
 * My Shop occasions sit on top, the same tiles as the Shop: choosing one shows its outfits, and saves new ones into it.
 * Only I can see them. Pieces still for sale can go straight into my bag.
 */
/** `openOccasion`: the occasion to start on, when it's opened from that occasion's arrow on Shop. */
export function OutfitsTab({ userId, openOccasion = null }: { userId: string; openOccasion?: string | null }) {
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [choices, setChoices] = useState<OutfitChoices | null>(null);
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [occasionId, setOccasionId] = useState<string | null>(openOccasion);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getOutfits(userId), getOutfitChoices(userId), getOccasions()]).then(async ([loaded, choosable, mine]) => {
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

  async function share(id: string, shared: boolean) {
    setError(null);
    const result = await setOutfitPublic(id, shared);
    if (result.ok) {
      setOutfits((current) => current?.map((outfit) => (outfit.id === id ? { ...outfit, isPublic: shared } : outfit)) ?? null);
    } else {
      setError(result.message);
    }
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
      {occasionId === null ? <OutfitSuggestions onKept={() => getOutfits(userId).then(show)} /> : null}
      <FormError message={error} />
      {shown.length > 0 ? (
        <Text accessibilityRole="header" style={styles.heading}>
          Your outfits
        </Text>
      ) : null}
      <OutfitCards outfits={shown} owner={{ onDelete: remove, onShare: share }} />
      <View style={[styles.make, shown.length > 0 && styles.makeAfterOutfits]}>
        <Text accessibilityRole="header" style={styles.heading}>
          Make your own
        </Text>
        <OutfitBuilder mine={choices.mine} shop={choices.shop} occasionId={occasionId} onSaved={() => getOutfits(userId).then(show)} />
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

const styles = StyleSheet.create({
  tab: { gap: 12 },
  // The prototype's section headings: small capitals.
  heading: { fontFamily: fonts.body, fontSize: 16, textTransform: "uppercase", color: colors.ink },
  make: { gap: 12 },
  makeAfterOutfits: { marginTop: 16 },
});
