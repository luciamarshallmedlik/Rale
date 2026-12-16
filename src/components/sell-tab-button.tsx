import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { colors } from "@/constants/theme";

/** The blue rounded square in the middle of the bottom bar: opens the camera to film pieces for sale. */
export function SellTabButton() {
  return (
    <View style={styles.slot}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sell" onPress={() => router.push("/capture")} style={styles.button}>
        <Icon name="video" size={22} color={colors.surface} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, alignItems: "center", justifyContent: "center" },
  button: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.cobalt,
  },
});
