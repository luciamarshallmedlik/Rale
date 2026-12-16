import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { EXAMPLE_OPACITY } from "@/components/example-tag";
import { colors, fonts, italicRoom, WIDE_SCREEN } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import { getSavedPayoutSetup, type Payout, totalPence, weeklyEarnings } from "@/lib/payouts";

const LOWEST_BAR = 0.04;
// Before the first sale, the chart shows the prototype's bars faded, as an example of what it will look like.
const EXAMPLE_BARS = [0.5, 0.33, 0.87, 0.66, 0.37, 1, 0.75, 0.66];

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
  const bars = highest > 0 ? weeks.map((pence) => Math.max(pence / highest, LOWEST_BAR)) : EXAMPLE_BARS;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`You've made ${formatPrice(madePence)}, ${formatPrice(pendingPence)} pending`}
      onPress={() => router.push("/payouts")}
      style={[styles.card, isWide && styles.cardWide, style]}
    >
      <View>
        <Text style={styles.label}>You&apos;ve made</Text>
        <Text style={[styles.amount, isWide && styles.amountWide]}>{formatPrice(madePence)}</Text>
      </View>
      <View style={[styles.chart, isWide && styles.chartWide, highest === 0 && { opacity: EXAMPLE_OPACITY }]}>
        {bars.map((share, index) => (
          <View key={index} style={[styles.bar, { height: `${share * 100}%` }, index === bars.length - 1 && styles.thisWeek]} />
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
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  cardWide: {
    padding: 24,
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
    height: 56,
  },
  chartWide: {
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
