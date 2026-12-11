import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, photoUrl } from "@/lib/listings";
import { getPurchases, type Purchase, purchaseSection, type PurchaseSection, purchaseStatus, purchaseTitle } from "@/lib/purchases";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; purchases: Purchase[] };

const SECTIONS: { key: PurchaseSection; label: string }[] = [
  { key: "on_its_way", label: "On its way" },
  { key: "bought", label: "Bought" },
  { key: "not_going_ahead", label: "Not going ahead" },
];

/** O5: my orders and requests, with where each one is. */
export default function Purchases() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const now = new Date();

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      getPurchases(userId).then((result) => {
        if (current) {
          setState(result.ok ? { status: "loaded", purchases: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Purchases
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && state.purchases.length === 0 ? (
          <Text style={styles.muted}>Nothing yet. Pieces you buy show up here, with where they are.</Text>
        ) : null}
        {state.status === "loaded"
          ? SECTIONS.map(({ key, label }) => {
              const inSection = state.purchases.filter((purchase) => purchaseSection(purchase, now) === key);
              return inSection.length === 0 ? null : (
                <View key={key} style={styles.section}>
                  <Text style={styles.sectionLabel}>{label}</Text>
                  {inSection.map((purchase) => (
                    <PurchaseRow key={purchase.id} purchase={purchase} section={key} now={now} />
                  ))}
                </View>
              );
            })
          : null}
      </View>
    </ScrollView>
  );
}

function PurchaseRow({ purchase, section, now }: { purchase: Purchase; section: PurchaseSection; now: Date }) {
  const photo = purchase.order_items[0]?.listing?.front_photo_path;
  const title = purchaseTitle(purchase);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${title}, ${purchaseStatus(purchase, now)}`}
      onPress={() => router.push(`/order/${purchase.id}`)}
      style={styles.row}
    >
      <View style={styles.thumb}>{photo ? <Image source={photoUrl(photo)} style={styles.photo} contentFit="cover" /> : null}</View>
      <View style={styles.details}>
        <Text style={styles.name}>{section === "bought" ? `${title} · ${formatPrice(purchase.items_pence)}` : title}</Text>
        {purchase.seller ? <Text style={styles.seller}>From {purchase.seller.display_name}</Text> : null}
        <Text style={[styles.status, section === "on_its_way" && styles.statusActive]}>{purchaseStatus(purchase, now)}</Text>
      </View>
      <View style={styles.track}>
        <Text style={styles.trackLabel}>{section === "on_its_way" ? "Track" : "View"}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  thumb: {
    width: 52,
    aspectRatio: 3 / 4,
    borderRadius: radius.small,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  details: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  seller: {
    marginTop: 2,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  status: {
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.selected,
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
  },
  statusActive: {
    backgroundColor: colors.highlight,
  },
  track: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  trackLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
});
