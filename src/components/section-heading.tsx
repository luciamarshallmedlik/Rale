import { StyleSheet, Text } from "react-native";

import { colors, fonts } from "@/constants/theme";

type SectionHeadingProps = { plain: string; italic?: string };

/** The prototype's section titles: capitals, often followed by an italic word. */
export function SectionHeading({ plain, italic }: SectionHeadingProps) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {italic ? `${plain} ` : plain}
      {italic ? <Text style={styles.italic}>{italic}</Text> : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  heading: {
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
