import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { EXAMPLE_LISTINGS, EXAMPLE_WARDROBE } from "@/constants/examples";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice, getListing, photoUrl } from "@/lib/listings";
import { forSale, MAX_ADDED, type OutfitPiece, saveOutfit } from "@/lib/outfits";
import { getSavedListings } from "@/lib/saved";
import { useSession } from "@/lib/session";
import { getWardrobePieces } from "@/lib/wardrobe";

type Choices = { start: OutfitPiece; mine: OutfitPiece[]; shop: OutfitPiece[] };
type Loaded = { status: "ready"; choices: Choices } | { status: "error"; message: string };

/** W9: put a piece together with up to 3 more of my own or from Shop, then save it or buy what's for sale. */
export default function CreateOutfit() {
  const { listing, piece } = useLocalSearchParams<{ listing?: string; piece?: string }>();
  const userId = useSession().session?.user.id;
  const insets = useSafeAreaInsets();
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [source, setSource] = useState<"mine" | "shop">("mine");
  const [added, setAdded] = useState<OutfitPiece[]>([]);
  // A piece for sale I've tapped on the board, to buy on its own instead of the whole outfit.
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    loadChoices(userId, { listingId: listing, pieceId: piece }).then((result) => current && setLoaded(result));
    return () => {
      current = false;
    };
  }, [userId, listing, piece]);

  if (!loaded) {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  if (loaded.status === "error") {
    return (
      <View style={[styles.centred, { paddingTop: insets.top }]}>
        <FormError message={loaded.message} />
        <BackButton />
      </View>
    );
  }

  const { start, mine, shop } = loaded.choices;
  const outfit = [start, ...added];
  const pickedPiece = outfit.find((item) => item.id === picked);
  const buyable = forSale(pickedPiece ? [pickedPiece] : outfit);
  const choices = source === "mine" ? mine : shop;

  function toggle(choice: OutfitPiece) {
    setSaved(false);
    if (choice.id === picked) {
      setPicked(null);
    }
    setAdded((current) =>
      current.some((item) => item.id === choice.id)
        ? current.filter((item) => item.id !== choice.id)
        : current.length < MAX_ADDED
          ? [...current, choice]
          : current,
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    const result = await saveOutfit(
      outfit.filter((item) => item.kind === "mine").map((item) => item.id),
      outfit.filter((item) => item.kind === "listing").map((item) => item.id),
    );
    setSaving(false);
    if (result.ok) {
      setSaved(true);
    } else {
      setError(result.message);
    }
  }

  const board = (
    <View style={[styles.boardColumn, !isWide && styles.boardColumnPhone]}>
      <Pressable accessible={false} onPress={() => setPicked(null)} style={styles.board}>
        {outfit.map((item, index) => (
          <View key={item.id} style={[styles.slot, { width: isWide ? "48%" : "23%" }, item.id === picked && styles.slotPicked]}>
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
            {index === 0 ? (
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
        {Array.from({ length: MAX_ADDED - added.length }, (_, index) => (
          <View key={`empty-${index}`} style={[styles.slot, styles.empty, { width: isWide ? "48%" : "23%" }]} />
        ))}
      </Pressable>
      <View style={isWide ? styles.actions : styles.actionsPhone}>
        {buyable.ids.length > 0 ? (
          <View style={styles.action}>
            <AddOutfitToBag key={buyable.ids.join()} listingIds={buyable.ids} totalPence={buyable.totalPence} />
          </View>
        ) : null}
        <View style={styles.action}>
          {saved ? (
            <Button label="Saved to Outfits" variant="highlight" onPress={() => router.push("/wardrobe?tab=Outfits")} />
          ) : (
            <Button label="Save outfit" variant="secondary" onPress={save} busy={saving} disabled={added.length === 0} />
          )}
        </View>
      </View>
      <FormError message={error} />
    </View>
  );

  return (
    <View style={[styles.backdrop, isWide ? styles.backdropWide : styles.backdropPhone]}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
      <View style={[styles.panel, isWide ? styles.panelWide : [styles.panelPhone, { paddingBottom: insets.bottom + 24 }]]}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              <Icon name="outfit" size={20} color={colors.ink} />
              <Text accessibilityRole="header" style={styles.title}>
                Create an outfit
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={styles.close}>
              <Icon name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>
          <View style={isWide ? styles.bodyWide : styles.bodyPhone}>
            {board}
            <View style={styles.picker}>
              <View style={styles.sources}>
                <SourceButton label="Your pieces" selected={source === "mine"} onPress={() => setSource("mine")} />
                <SourceButton label="Shop" selected={source === "shop"} onPress={() => setSource("shop")} />
              </View>
              {added.length === MAX_ADDED ? <Text style={styles.text}>An outfit has up to 4 pieces. Take one out to add another.</Text> : null}
              {choices.length === 0 ? (
                <>
                  <View style={styles.note}>
                    <ExampleTag inline />
                    <Text style={[styles.text, styles.noteText]}>
                      {source === "mine" ? "Pieces you've saved to your wardrobe will appear here." : "Pieces you save in Shop will appear here."}
                    </Text>
                  </View>
                  <ExampleChoices source={source} isWide={isWide} />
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
                        style={[styles.choice, { width: isWide ? "23.8%" : "32%" }, chosen && styles.chosen]}
                      >
                        <Photo url={choice.photoUrl} label={choice.name} />
                        {choice.kind === "listing" && choice.pricePence !== null ? (
                          <Text style={styles.price}>{formatPrice(choice.pricePence)}</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function close() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/shop");
  }
}

/** Before I have any pieces to choose from, a faded grid shows what will appear, as in the prototype. */
function ExampleChoices({ source, isWide }: { source: "mine" | "shop"; isWide: boolean }) {
  const examples =
    source === "mine"
      ? EXAMPLE_WARDROBE.map((example) => ({ title: example.title, photo: example.photo, price: null }))
      : EXAMPLE_LISTINGS.map((example) => ({ title: example.title, photo: example.photo, price: example.price }));
  return (
    <View style={[styles.grid, { opacity: EXAMPLE_OPACITY }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {examples.map((example) => (
        <View key={example.title} style={[styles.choice, { width: isWide ? "23.8%" : "32%" }]}>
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.source, selected && styles.sourceSelected]}
    >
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

async function loadChoices(userId: string, start: { listingId?: string; pieceId?: string }): Promise<Loaded> {
  const [pieces, saved, listing] = await Promise.all([
    getWardrobePieces(userId),
    getSavedListings(userId),
    start.listingId ? getListing(start.listingId) : Promise.resolve(null),
  ]);
  for (const result of [pieces, saved, listing]) {
    if (result && !result.ok) {
      return { status: "error", message: result.message };
    }
  }
  const mine: OutfitPiece[] = (pieces.ok ? pieces.value : [])
    .filter((item) => item.status === "saved" && !item.archived)
    .map((item) => ({ kind: "mine", id: item.id, name: item.category ?? "Your piece", photoUrl: item.frontPhotoUrl }));
  const shop: OutfitPiece[] = (saved.ok ? saved.value : [])
    .filter((item) => item.status === "live")
    .map((item) => ({
      kind: "listing",
      id: item.id,
      name: item.title,
      photoUrl: item.front_photo_path ? photoUrl(item.front_photo_path) : null,
      pricePence: item.price_pence,
      forSale: true,
    }));

  let first: OutfitPiece | undefined;
  if (listing?.ok && listing.value?.status === "live") {
    const { id, title, price_pence, front_photo_path, seller_id } = listing.value;
    first = {
      kind: "listing",
      id,
      name: title,
      photoUrl: front_photo_path ? photoUrl(front_photo_path) : null,
      pricePence: price_pence,
      forSale: seller_id !== userId,
    };
  } else if (start.pieceId) {
    first = mine.find((item) => item.id === start.pieceId);
  }
  if (!first) {
    return { status: "error", message: "This piece can't go in an outfit. It may have sold or been removed." };
  }
  const startId = first.id;
  return {
    status: "ready",
    choices: { start: first, mine: mine.filter((item) => item.id !== startId), shop: shop.filter((item) => item.id !== startId) },
  };
}

const styles = StyleSheet.create({
  centred: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: colors.background },
  backdrop: { flex: 1, backgroundColor: "rgba(21,20,19,0.55)" },
  backdropWide: { alignItems: "center", justifyContent: "center", padding: 32 },
  backdropPhone: { justifyContent: "flex-end" },
  panel: { backgroundColor: colors.surface },
  panelWide: { width: "100%", maxWidth: 900, maxHeight: "100%", borderRadius: 22, paddingTop: 24, paddingHorizontal: 26, paddingBottom: 28 },
  panelPhone: { maxHeight: "92%", borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  headerTitle: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  close: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20, backgroundColor: colors.selected },
  bodyWide: { flexDirection: "row", alignItems: "flex-start", gap: 24 },
  bodyPhone: { gap: 16 },
  boardColumn: { width: 280, maxWidth: "100%", alignSelf: "flex-start" },
  // On phones the board fills the sheet, as in the prototype.
  boardColumnPhone: { width: "100%" },
  board: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8, padding: 10, borderRadius: 14, backgroundColor: colors.background },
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
  picker: { flex: 1, minWidth: 0, gap: 10 },
  sources: { flexDirection: "row", gap: 6 },
  source: { minHeight: 38, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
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
