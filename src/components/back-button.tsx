import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";

// A page opened straight from a link (or a refresh on web) has nothing to go back to, so go to where the app opens.
export function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/");
  }
}

export function BackButton() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.button}>
      <Text style={styles.label}>‹ Back</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
});
