import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getSavedPayoutSetup, type Payout, totalPence } from "@/lib/payouts";


/** The Sell tab's payouts card: what's pending and paid, and a nudge to set up payouts. Hidden if it can't load. */
export function PayoutsCard({ sellerId, payouts, style }: { sellerId: string; payouts: Payout[]; style?: object }) {
  const [ready, setReady] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getSavedPayoutSetup(sellerId).then((setup) => {
        if (current && setup.ok) {
          setReady(setup.value === "ready");
        }
      });
      return () => {
        current = false;
      };
    }, [sellerId]),
  );

  if (ready === null) {
    return null;
  }
  const pendingPence = totalPence(payouts, "pending");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Payouts, ${formatPrice(pendingPence)} pending`}
      onPress={() => router.push("/payouts")}
      style={[styles.card, style]}
    >
      <View>
        <Text style={styles.label}>Payouts pending</Text>
        <Text style={styles.amount}>{formatPrice(pendingPence)}</Text>
        <Text style={styles.label}>{formatPrice(totalPence(payouts, "sent"))} paid so far</Text>
      </View>
      <Text style={styles.link}>{ready ? "See payouts" : "Set up payouts to get paid"}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    justifyContent: "space-between",
    gap: 18,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  amount: {
    marginVertical: 6,
    fontFamily: fonts.serifItalic,
    fontSize: 48,
    lineHeight: 52,
    color: colors.ink,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
