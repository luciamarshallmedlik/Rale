import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getPayouts, getSavedPayoutSetup, totalPence } from "@/lib/payouts";

type Summary = { pendingPence: number; paidPence: number; ready: boolean };

/** The Sell tab's payouts card: what's pending and paid, and a nudge to set up payouts. Hidden if it can't load. */
export function PayoutsCard({ sellerId, style }: { sellerId: string; style?: object }) {
  const [summary, setSummary] = useState<Summary | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getPayouts(sellerId), getSavedPayoutSetup(sellerId)]).then(([payouts, setup]) => {
        if (current && payouts.ok && setup.ok) {
          setSummary({
            pendingPence: totalPence(payouts.value, "pending"),
            paidPence: totalPence(payouts.value, "sent"),
            ready: setup.value === "ready",
          });
        }
      });
      return () => {
        current = false;
      };
    }, [sellerId]),
  );

  if (!summary) {
    return null;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Payouts, ${formatPrice(summary.pendingPence)} pending`}
      onPress={() => router.push("/payouts")}
      style={[styles.card, style]}
    >
      <View>
        <Text style={styles.label}>Payouts pending</Text>
        <Text style={styles.amount}>{formatPrice(summary.pendingPence)}</Text>
        <Text style={styles.label}>{formatPrice(summary.paidPence)} paid so far</Text>
      </View>
      <Text style={styles.link}>{summary.ready ? "See payouts" : "Set up payouts to get paid"}</Text>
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
