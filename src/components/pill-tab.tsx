import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";

type PillTabProps = { label: string; selected: boolean; onPress: () => void; small?: boolean };

/** The prototype's outlined tab pill, filled olive when chosen. */
export function PillTab({ label, selected, onPress, small = false }: PillTabProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, small && styles.small, selected && styles.selected]}
    >
      <Text style={[styles.label, small && styles.smallLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tab: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  small: {
    minHeight: 36,
    paddingHorizontal: 14,
  },
  selected: {
    backgroundColor: colors.highlight,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  smallLabel: {
    fontSize: 13,
  },
});
