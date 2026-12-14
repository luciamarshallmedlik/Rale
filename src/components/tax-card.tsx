import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { getTaxStatus, needsTaxDetails, type TaxStatus } from "@/lib/tax";

/** The Sell tab's prompt for sellers over HMRC's reporting threshold who haven't given their tax details. */
export function TaxCard({ style }: { style?: object }) {
  const [status, setStatus] = useState<TaxStatus | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getTaxStatus().then((result) => {
        if (current && result.ok) {
          setStatus(result.value);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  if (!status || !needsTaxDetails(status)) {
    return null;
  }
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push("/tax-details")} style={[styles.card, style]}>
      <Text style={styles.title}>{status.payouts_held ? "Your payouts are on hold" : "Add your tax details"}</Text>
      <Text style={styles.text}>
        You&apos;ve made {status.sales} sales this year, so RALE has to report them to HMRC.
        {status.payouts_held ? " Add your tax details to get paid again." : " Add your tax details to keep getting paid."}
      </Text>
      <Text style={styles.link}>Add them now</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
