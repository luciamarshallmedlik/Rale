import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "highlight";
  busy?: boolean;
  disabled?: boolean;
};

export function Button({ label, onPress, variant = "primary", busy = false, disabled = false }: ButtonProps) {
  const isPrimary = variant === "primary";
  const variantStyle = { primary: styles.primary, secondary: styles.secondary, highlight: styles.highlight }[variant];
  const inactive = busy || disabled;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.button, variantStyle, inactive && styles.inactive]}
    >
      {busy ? (
        <ActivityIndicator color={isPrimary ? colors.background : colors.ink} />
      ) : (
        <Text style={[styles.label, { color: isPrimary ? colors.background : colors.ink }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: {
    backgroundColor: colors.ink,
  },
  secondary: {
    borderWidth: 1,
    borderColor: colors.ink,
  },
  highlight: {
    backgroundColor: colors.highlight,
  },
  inactive: {
    opacity: 0.5,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 15,
  },
});
