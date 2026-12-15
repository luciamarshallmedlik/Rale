import { StyleSheet, Text, View } from "react-native";

import { PictureTile } from "@/components/picture-tile";
import { colors, fonts, radius } from "@/constants/theme";
import { rulePicture } from "@/lib/rule-pictures";
import type { StyleRule } from "@/lib/rules";

/** A rule as a picture with its words below, or its words set large when there's nothing to picture. Nevers are crossed. */
export function RuleTile({ rule }: { rule: StyleRule }) {
  const picture = rulePicture(rule);
  return (
    <View accessible accessibilityLabel={rule.group === "Nevers" ? `Never: ${rule.body}` : rule.body} style={styles.tile}>
      <View>
        <PictureTile picture={picture} words={picture === null ? rule.body : undefined} />
        {rule.group === "Nevers" ? (
          <View style={styles.never}>
            <Text style={styles.neverText}>×</Text>
          </View>
        ) : null}
      </View>
      {picture === null ? null : (
        <Text style={styles.label} numberOfLines={2}>
          {rule.body}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { gap: 4 },
  label: { fontFamily: fonts.body, fontSize: 12, color: colors.ink },
  never: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  neverText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 17, color: colors.background },
});
