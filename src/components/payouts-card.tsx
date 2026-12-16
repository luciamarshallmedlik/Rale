import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { colors, fonts, italicRoom, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getSavedPayoutSetup, type Payout, totalPence, weeklyEarnings } from "@/lib/payouts";

const LOWEST_BAR = 0.04;

/** The Sell tab's earnings card, as in the prototype: what I've made, a bar per week, and what's pending. */
export function PayoutsCard({ sellerId, payouts, style }: { sellerId: string; payouts: Payout[]; style?: object }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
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

  const pendingPence = totalPence(payouts, "pending");
  const madePence = totalPence(payouts, "sent") + pendingPence;
  const weeks = weeklyEarnings(payouts, new Date());
  const highest = Math.max(...weeks);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`You've made ${formatPrice(madePence)}, ${formatPrice(pendingPence)} pending`}
      onPress={() => router.push("/payouts")}
      style={[styles.card, style]}
    >
      <View>
        <Text style={styles.label}>You&apos;ve made</Text>
        <Text style={[styles.amount, isWide && styles.amountWide]}>{formatPrice(madePence)}</Text>
      </View>
      <View style={styles.chart}>
        {weeks.map((pence, index) => (
          <View
            key={index}
            style={[
              styles.bar,
              { height: `${Math.max(highest > 0 ? pence / highest : 0, LOWEST_BAR) * 100}%` },
              index === weeks.length - 1 && styles.thisWeek,
            ]}
          />
        ))}
      </View>
      <View style={styles.foot}>
        <Text style={styles.label}>{formatPrice(pendingPence)} pending</Text>
        <Text style={styles.link}>{ready === false ? "Set up payouts to get paid" : "See payouts"}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    justifyContent: "space-between",
    gap: 18,
    padding: 24,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  amount: {
    ...italicRoom,
    marginTop: 10,
    fontFamily: fonts.serifItalic,
    fontSize: 56,
    // Taller than the text, so iPhones don't cut off the top of the £.
    lineHeight: 68,
    color: colors.ink,
  },
  amountWide: {
    fontSize: 84,
    lineHeight: 100,
  },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    height: 80,
  },
  bar: {
    flex: 1,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: "#CFC8BD",
  },
  thisWeek: {
    backgroundColor: colors.ink,
  },
  foot: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
