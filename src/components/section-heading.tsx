import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";

type SectionHeadingProps = { plain: string; italic?: string; action?: ReactNode };

/** The prototype's section titles: capitals, often followed by an italic word, with a link or button on the right. */
export function SectionHeading({ plain, italic, action }: SectionHeadingProps) {
  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" style={styles.heading}>
        {italic ? `${plain} ` : plain}
        {italic ? <Text style={styles.italic}>{italic}</Text> : null}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  heading: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    textTransform: "uppercase",
  },
  italic: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    textTransform: "none",
  },
});
