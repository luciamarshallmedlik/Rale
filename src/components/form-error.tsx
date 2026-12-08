import { StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";

export function FormError({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: {
    fontFamily: fonts.body,
    color: colors.error,
    fontSize: 14,
  },
});
