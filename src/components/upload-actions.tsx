import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { colors, fonts, WIDE_SCREEN } from "@/constants/theme";

const ACTIONS: { label: string; kind: string; icon: IconName; primary: boolean }[] = [
  { label: "Upload photos or video", kind: "images", icon: "upload", primary: true },
  { label: "Write an article", kind: "article", icon: "article", primary: false },
  { label: "Create a guide", kind: "guide", icon: "outfit", primary: false },
];

/** The prototype's three ways to post, at the top of Wardrobe → Uploads. */
export function UploadActions() {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
    <View style={[styles.row, !isWide && styles.column]}>
      {ACTIONS.map((action) => (
        <Pressable
          key={action.kind}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/new-post", params: { kind: action.kind } })}
          style={[styles.action, action.primary && styles.primary]}
        >
          <Icon name={action.icon} size={22} color={action.primary ? colors.surface : colors.ink} />
          <Text style={[styles.label, action.primary && styles.primaryLabel]}>{action.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 8,
  },
  column: {
    flexDirection: "column",
  },
  action: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 58,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  primary: {
    backgroundColor: colors.cobalt,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  primaryLabel: {
    color: colors.surface,
  },
});
