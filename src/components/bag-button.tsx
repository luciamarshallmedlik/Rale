import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts } from "@/constants/theme";
import { useBagCount } from "@/lib/bag";

/** The bag icon in the page header, with the prototype's lime count badge. */
export function BagButton() {
  const count = useBagCount();
  const label = count ? `Bag, ${count} ${count === 1 ? "piece" : "pieces"}` : "Bag";

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push("/bag")} style={styles.button}>
      <Icon name="shop" size={22} color={colors.ink} />
      {count ? (
        <Text style={styles.badge} accessible={false}>
          {count > 99 ? "99+" : count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: 2,
    top: 3,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: colors.highlight,
    textAlign: "center",
    lineHeight: 16,
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.ink,
  },
});
