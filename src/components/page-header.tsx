import { router } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { colors, WIDE_SCREEN } from "@/constants/theme";

/** The logo bar at the top of each main screen. On phones it holds Settings, which wide screens keep in the sidebar. */
export function PageHeader() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
      <Logo size={24} />
      {width < WIDE_SCREEN ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push("/settings")}
          style={styles.settings}
        >
          <Icon name="settings" size={22} color={colors.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  settings: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
