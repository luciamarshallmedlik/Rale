import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { OutfitBuilder } from "@/components/outfit-builder";
import { colors, fonts, WIDE_SCREEN } from "@/constants/theme";
import { getListing, photoUrl } from "@/lib/listings";
import { getOutfitChoices } from "@/lib/outfit-choices";
import type { OutfitPiece } from "@/lib/outfits";
import { useSession } from "@/lib/session";

type Choices = { start: OutfitPiece; mine: OutfitPiece[]; shop: OutfitPiece[] };
type Loaded = { status: "ready"; choices: Choices } | { status: "error"; message: string };

/** W9: put a piece together with up to 3 more of my own or from Shop, then save it or buy what's for sale. */
export default function CreateOutfit() {
  const { listing, piece } = useLocalSearchParams<{ listing?: string; piece?: string }>();
  const userId = useSession().session?.user.id;
  const insets = useSafeAreaInsets();
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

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
          <OutfitBuilder {...loaded.choices} />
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

async function loadChoices(userId: string, start: { listingId?: string; pieceId?: string }): Promise<Loaded> {
  const [choices, listing] = await Promise.all([getOutfitChoices(userId), start.listingId ? getListing(start.listingId) : Promise.resolve(null)]);
  if (!choices.ok) {
    return { status: "error", message: choices.message };
  }
  if (listing && !listing.ok) {
    return { status: "error", message: listing.message };
  }
  const { mine, shop } = choices.value;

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
});
