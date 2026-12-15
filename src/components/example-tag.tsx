import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";

/** How faded an example tile is, so it reads as a preview rather than something of mine. */
export const EXAMPLE_OPACITY = 0.45;

/** The "Example" label on a faded example, over the top left of its photo, or in line with other content. */
export function ExampleTag({ inline = false }: { inline?: boolean }) {
  return (
    <View style={[styles.tag, inline && styles.inline]}>
      <Text style={styles.text}>Example</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    position: "absolute",
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  inline: { position: "relative", top: 0, left: 0, alignSelf: "flex-start", backgroundColor: colors.chip },
  text: { fontFamily: fonts.body, fontSize: 11, color: colors.ink },
});
