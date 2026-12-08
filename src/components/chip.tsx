import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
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
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  selectedLabel: {
    color: colors.background,
  },
});
