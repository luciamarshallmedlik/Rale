import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { getMyFitting, skipFitting } from "@/lib/fitting";

/** W1: asks people who haven't taken the Fitting, or skipped it, to take it. A failed check just hides the card. */
export function FittingInvite() {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getMyFitting().then((result) => {
        if (current) {
          setShow(result.ok && (result.value === null || (!result.value.finishedAt && !result.value.skippedAt)));
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  async function notNow() {
    const skipped = await skipFitting();
    if (!skipped.ok) {
      return setError(skipped.message);
    }
    setShow(false);
  }

  if (!show) {
    return null;
  }
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        The Fitting
      </Text>
      <Text style={styles.text}>Seven short chapters about your style. Your answers set up your first wardrobe rules.</Text>
      <FormError message={error} />
      <View style={styles.row}>
        <View style={styles.half}>
          <Button label="Start" onPress={() => router.push("/fitting")} />
        </View>
        <View style={styles.half}>
          <Button label="Not now" variant="secondary" onPress={notNow} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 18,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  half: {
    flex: 1,
  },
});
