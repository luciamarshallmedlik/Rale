import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Selected shows olive with black text instead of black with light text. */
  olive?: boolean;
};

export function Chip({ label, selected, onPress, olive = false }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && (olive ? styles.selectedOlive : styles.selected)]}
    >
      <Text style={[styles.label, selected && !olive && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.chipLine,
    borderRadius: radius.pill,
  },
  selected: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  selectedOlive: {
    borderColor: colors.highlight,
    backgroundColor: colors.highlight,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  selectedLabel: {
    color: colors.background,
  },
});
