import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddOutfitToBag } from "@/components/add-outfit-to-bag";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { getListing, photoUrl } from "@/lib/listings";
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
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [source, setSource] = useState<"mine" | "shop">("mine");
  const [added, setAdded] = useState<OutfitPiece[]>([]);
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
  const buyable = forSale(outfit);
  const choices = source === "mine" ? mine : shop;

  function toggle(choice: OutfitPiece) {
    setSaved(false);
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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}>
      <BackButton />
      <Text accessibilityRole="header" style={styles.title}>
        Create an outfit
      </Text>

      <View style={styles.board}>
        {outfit.map((item, index) => (
          <View key={item.id} style={styles.slot}>
            <Photo url={item.photoUrl} label={item.name} />
            {index === 0 ? (
              <Text style={styles.caption}>This piece</Text>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Take out ${item.name}`} onPress={() => toggle(item)} style={styles.remove}>
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            )}
          </View>
        ))}
        {Array.from({ length: MAX_ADDED - added.length }, (_, index) => (
          <View key={`empty-${index}`} style={[styles.slot, styles.empty]} />
        ))}
      </View>

      {saved ? (
        <Button label="Saved to Outfits" variant="highlight" onPress={() => router.push("/wardrobe?tab=Outfits")} />
      ) : (
        <Button label="Save outfit" variant="secondary" onPress={save} busy={saving} disabled={added.length === 0} />
      )}
      <FormError message={error} />
      <AddOutfitToBag key={buyable.ids.join()} listingIds={buyable.ids} totalPence={buyable.totalPence} />

      <View style={styles.chips}>
        <Chip label="Your pieces" selected={source === "mine"} onPress={() => setSource("mine")} />
        <Chip label="Shop" selected={source === "shop"} onPress={() => setSource("shop")} />
      </View>
      {added.length === MAX_ADDED ? <Text style={styles.text}>An outfit has up to 4 pieces. Take one out to add another.</Text> : null}
      {choices.length === 0 ? (
        <Text style={styles.text}>
          {source === "mine" ? "Pieces you've saved to your wardrobe will appear here." : "Pieces you save in Shop will appear here."}
        </Text>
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
                style={[styles.choice, chosen && styles.chosen]}
              >
                <Photo url={choice.photoUrl} label={choice.name} />
                <Text style={styles.choiceName} numberOfLines={1}>
                  {choice.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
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
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, padding: 20, paddingBottom: 40 },
  centred: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: colors.background },
  title: { fontFamily: fonts.serifItalic, fontSize: 34, lineHeight: 38, color: colors.ink },
  board: { flexDirection: "row", gap: 8 },
  slot: { flex: 1, aspectRatio: 3 / 4, gap: 4 },
  empty: { borderRadius: radius.card, borderWidth: 1, borderStyle: "dashed", borderColor: colors.chipLine },
  photo: { width: "100%", aspectRatio: 3 / 4, borderRadius: radius.card, backgroundColor: colors.placeholder },
  noPhoto: { backgroundColor: colors.placeholder },
  caption: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  removeText: { fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  chips: { flexDirection: "row", gap: 8 },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  choice: { width: "31%", gap: 4, padding: 2, borderRadius: radius.card, borderWidth: 2, borderColor: "transparent" },
  chosen: { borderColor: colors.ink },
  choiceName: { fontFamily: fonts.body, fontSize: 12, color: colors.ink },
});
