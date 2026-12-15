import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { goBack } from "@/components/back-button";
import { BagButton } from "@/components/bag-button";
import { Icon } from "@/components/icon";
import { InboxButton } from "@/components/inbox-button";
import { Logo } from "@/components/logo";
import { colors, fonts, radius, WIDE_SCREEN, widePage } from "@/constants/theme";

/**
 * The logo bar at the top of each screen, with the inbox and bag. On phones it also holds Settings, which wide screens keep in the sidebar.
 * Screens below the main tabs show the prototype's black Back pill before the logo. `actions` sit in the bar before the inbox.
 */
export function PageHeader({ showBack = false, actions }: { showBack?: boolean; actions?: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + 16 }, width >= WIDE_SCREEN && styles.headerWide]}>
      <View style={styles.start}>
        {showBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.back}>
            <Text style={styles.backLabel}>‹ Back</Text>
          </Pressable>
        ) : null}
        <Logo size={18} />
      </View>
      <View style={styles.actions}>
        {actions ? <View style={styles.extra}>{actions}</View> : null}
        <InboxButton />
        <BagButton />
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
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.background,
  },
  start: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  back: {
    minHeight: 38,
    justifyContent: "center",
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  backLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
  },
  headerWide: widePage,
  extra: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginRight: 10,
  },
  actions: {
    flexDirection: "row",
    gap: 4,
  },
  settings: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
