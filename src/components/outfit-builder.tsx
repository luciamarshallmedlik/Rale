import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { Button } from "@/components/button";
import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { EXAMPLE_LISTINGS, EXAMPLE_WARDROBE } from "@/constants/examples";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { forSale, MAX_ADDED, type OutfitPiece, saveOutfit } from "@/lib/outfits";

const MAX_PIECES = MAX_ADDED + 1;

type OutfitBuilderProps = {
  /** The piece the outfit starts from. Without one, I pick all of them. */
  start?: OutfitPiece;
  mine: OutfitPiece[];
  shop: OutfitPiece[];
  /** In Wardrobe → Outfits the board sits on the page as in the prototype, and empties once saved. */
  onSaved?: () => void;
  /** The occasion chosen in Wardrobe → Outfits, which a saved outfit goes into. */
  occasionId?: string | null;
};

/** W9: a board of up to 4 pieces, my own or from Shop, to save as an outfit or buy what's for sale. */
export function OutfitBuilder({ start, mine, shop, onSaved, occasionId = null }: OutfitBuilderProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const inPage = onSaved !== undefined;
  const [source, setSource] = useState<"mine" | "shop">("mine");
  const [added, setAdded] = useState<OutfitPiece[]>([]);
  // A piece for sale I've tapped on the board, to buy on its own instead of the whole outfit.
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const outfit = start ? [start, ...added] : added;
  const pickedPiece = outfit.find((item) => item.id === picked);
  const buyable = forSale(pickedPiece ? [pickedPiece] : outfit);
  const choices = source === "mine" ? mine : shop;
  const full = outfit.length === MAX_PIECES;
  const slotWidth = isWide || inPage ? "48%" : "23%";
  const choiceWidth = isWide || inPage ? "23.5%" : "32%";

  function toggle(choice: OutfitPiece) {
    setSaved(false);
    if (choice.id === picked) {
      setPicked(null);
    }
    setAdded((current) =>
      current.some((item) => item.id === choice.id) ? current.filter((item) => item.id !== choice.id) : full ? current : [...current, choice],
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    const result = await saveOutfit(
      outfit.filter((item) => item.kind === "mine").map((item) => item.id),
      outfit.filter((item) => item.kind === "listing").map((item) => item.id),
      occasionId,
    );
    setSaving(false);
    if (!result.ok) {
      return setError(result.message);
    }
    if (onSaved) {
      setAdded([]);
      setPicked(null);
      onSaved();
    } else {
      setSaved(true);
    }
  }

  const board = (
    <View style={[styles.boardColumn, !isWide && styles.boardColumnPhone]}>
      <Pressable accessible={false} onPress={() => setPicked(null)} style={[styles.board, inPage && styles.boardInPage]}>
        {outfit.map((item) => (
          <View key={item.id} style={[styles.slot, { width: slotWidth }, item.id === picked && styles.slotPicked]}>
            {item.kind === "listing" && item.forSale ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Pick ${item.name}`}
                accessibilityState={{ selected: item.id === picked }}
                onPress={() => setPicked(item.id === picked ? null : item.id)}
              >
                <Photo url={item.photoUrl} label={item.name} />
              </Pressable>
            ) : (
              <Photo url={item.photoUrl} label={item.name} />
            )}
            {item.id === start?.id ? (
              <Text style={styles.thisPiece} numberOfLines={1}>
                This piece
              </Text>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Take out ${item.name}`} onPress={() => toggle(item)} style={styles.remove}>
                <Icon name="close" size={12} color={colors.ink} />
              </Pressable>
            )}
          </View>
        ))}
        {Array.from({ length: MAX_PIECES - outfit.length }, (_, index) => (
          <View key={`empty-${index}`} style={[styles.slot, styles.empty, { width: slotWidth }]} />
        ))}
      </Pressable>
      <View style={isWide || inPage ? styles.actions : styles.actionsPhone}>
        {buyable.ids.length > 0 ? (
          <View style={styles.action}>
            <AddOutfitToBag key={buyable.ids.join()} listingIds={buyable.ids} totalPence={buyable.totalPence} />
          </View>
        ) : null}
        <View style={styles.action}>
          {saved ? (
            <Button label="Saved to Outfits" variant="highlight" onPress={() => router.push("/wardrobe?tab=Outfits")} />
          ) : inPage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: outfit.length < 2 || saving, busy: saving }}
              disabled={outfit.length < 2 || saving}
              onPress={save}
              style={[styles.saveInPage, outfit.length < 2 && styles.inactive]}
            >
              <Text style={styles.saveInPageLabel}>Save outfit</Text>
            </Pressable>
          ) : (
            <Button label="Save outfit" variant="secondary" onPress={save} busy={saving} disabled={outfit.length < 2} />
          )}
        </View>
      </View>
      <FormError message={error} />
    </View>
  );

  return (
    <View style={isWide ? styles.bodyWide : styles.bodyPhone}>
      {board}
      <View style={styles.picker}>
        <View style={styles.sources}>
          <SourceButton label="Your pieces" selected={source === "mine"} onPress={() => setSource("mine")} />
          <SourceButton label="Shop" selected={source === "shop"} onPress={() => setSource("shop")} />
        </View>
        {full ? <Text style={styles.text}>An outfit has up to 4 pieces. Take one out to add another.</Text> : null}
        {choices.length === 0 ? (
          <>
            <View style={styles.note}>
              <ExampleTag inline />
              <Text style={[styles.text, styles.noteText]}>
                {source === "mine" ? "Pieces you've saved to your wardrobe will appear here." : "Pieces you save in Shop will appear here."}
              </Text>
            </View>
            <ExampleChoices source={source} width={choiceWidth} />
          </>
        ) : (
          <View style={styles.grid}>
            {choices.map((choice) => {
              const chosen = added.some((item) => item.id === choice.id);
              return (
                <Pressable
                  key={choice.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${chosen ? "Take out" : "Add"} ${choice.name}`}
                  accessibilityState={{ selected: chosen }}
                  onPress={() => toggle(choice)}
                  style={[styles.choice, { width: choiceWidth }, chosen && styles.chosen]}
                >
                  <Photo url={choice.photoUrl} label={choice.name} />
                  {choice.kind === "listing" && choice.pricePence !== null ? <Text style={styles.price}>{formatPrice(choice.pricePence)}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

/** Before I have any pieces to choose from, a faded grid shows what will appear, as in the prototype. */
function ExampleChoices({ source, width }: { source: "mine" | "shop"; width: `${number}%` }) {
  const examples =
    source === "mine"
      ? EXAMPLE_WARDROBE.map((example) => ({ title: example.title, photo: example.photo, price: null }))
      : EXAMPLE_LISTINGS.map((example) => ({ title: example.title, photo: example.photo, price: example.price }));
  return (
    <View style={[styles.grid, { opacity: EXAMPLE_OPACITY }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {examples.map((example) => (
        <View key={example.title} style={[styles.choice, { width }]}>
          <View style={[styles.photo, styles.noPhoto]}>
            {example.photo ? <Image source={example.photo} contentFit="cover" style={[StyleSheet.absoluteFill, styles.examplePhoto]} /> : null}
          </View>
          {example.price ? <Text style={styles.price}>{example.price}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function SourceButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.source, selected && styles.sourceSelected]}>
      <Text style={[styles.sourceLabel, selected && styles.sourceLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

function Photo({ url, label }: { url: string | null; label: string }) {
  return url ? (
    <Image accessibilityLabel={label} source={url} contentFit="cover" style={styles.photo} />
  ) : (
    <View accessibilityLabel={label} style={[styles.photo, styles.noPhoto]} />
  );
}

const styles = StyleSheet.create({
  bodyWide: { flexDirection: "row", alignItems: "flex-start", gap: 24 },
  bodyPhone: { gap: 16 },
  boardColumn: { width: 280, maxWidth: "100%", alignSelf: "flex-start" },
  // On phones the board fills the width, as in the prototype.
  boardColumnPhone: { width: "100%" },
  board: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, padding: 10, borderRadius: 14, backgroundColor: colors.background },
  boardInPage: { backgroundColor: colors.surface },
  slot: { aspectRatio: 3 / 4, borderRadius: 10, overflow: "hidden" },
  slotPicked: { borderWidth: 3, borderColor: colors.highlight },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: "#BDB5A8" },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: 10, backgroundColor: colors.placeholder },
  noPhoto: { backgroundColor: colors.placeholder },
  thisPiece: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  remove: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: colors.photoPill,
  },
  actions: { gap: 6, marginTop: 10 },
  actionsPhone: { flexDirection: "row", gap: 6, marginTop: 10 },
  action: { flex: 1 },
  saveInPage: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.ink },
  saveInPageLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  inactive: { opacity: 0.4 },
  picker: { flex: 1, minWidth: 0, gap: 10 },
  sources: { flexDirection: "row", gap: 6 },
  source: { minHeight: 40, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
  sourceSelected: { backgroundColor: colors.ink },
  sourceLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  sourceLabelSelected: { color: colors.background },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  choice: { borderRadius: 10, borderWidth: 3, borderColor: "transparent" },
  chosen: { borderColor: colors.highlight },
  examplePhoto: { borderRadius: 10 },
  note: { flexDirection: "row", alignItems: "center", gap: 8 },
  noteText: { flex: 1 },
  price: {
    position: "absolute",
    left: 4,
    bottom: 4,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.ink,
    backgroundColor: colors.background,
  },
});
