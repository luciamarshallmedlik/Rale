import { StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";

export function Logo({ size }: { size: number }) {
  return (
    <Text accessibilityRole="header" style={[styles.logo, { fontSize: size, letterSpacing: size * 0.14 }]}>
      RALE
    </Text>
  );
}

const styles = StyleSheet.create({
  logo: {
    fontFamily: fonts.logo,
    color: colors.ink,
  },
});
