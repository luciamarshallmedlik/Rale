import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import type { Detail } from "@/lib/dictation";

type DetailChipsProps = { details: readonly Detail[]; mentioned: Set<Detail>; missingMessage: string | null; heard: string };

/** S2: the details to say about a piece, each crossed out once said, with what's missing and what the phone heard. */
export function DetailChips({ details, mentioned, missingMessage, heard }: DetailChipsProps) {
  return (
    <>
      <View style={styles.chips}>
        {details.map((detail) => (
          <Text key={detail} style={[styles.chip, mentioned.has(detail) && styles.chipDone]}>
            {detail}
          </Text>
        ))}
      </View>
      {missingMessage ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {missingMessage}
        </Text>
      ) : null}
      {heard ? (
        <Text style={styles.heard} numberOfLines={3}>
          {heard}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  chip: {
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  chipDone: {
    color: "rgba(245, 242, 236, 0.7)",
    backgroundColor: "rgba(245, 242, 236, 0.25)",
    textDecorationLine: "line-through",
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.highlight,
    textAlign: "center",
  },
  heard: {
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    lineHeight: 24,
    color: colors.background,
    textAlign: "center",
  },
});
