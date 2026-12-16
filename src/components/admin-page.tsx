import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fonts, italicRoom } from "@/constants/theme";

/** A page of the admin app: a title and its content, wide enough for tables. */
export function AdminPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

export const adminStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  cell: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  heading: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
  },
  form: {
    gap: 12,
    maxWidth: 480,
  },
  card: {
    gap: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
  },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});

const styles = StyleSheet.create({
  content: {
    gap: 16,
    padding: 32,
    maxWidth: 1100,
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    color: colors.ink,
  },
  body: {
    gap: 12,
  },
});
