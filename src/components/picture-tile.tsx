import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import type { Picture } from "@/lib/fitting";

type Props = { picture: Picture; selected?: boolean; words?: string };

/**
 * A square picture: a photo, a colour swatch, or a plain tile while its photo is still to come.
 * A plain tile can carry words instead, set large, for a rule with nothing to picture.
 */
export function PictureTile({ picture, selected = false, words }: Props) {
  if (picture === null) {
    return (
      <View style={[styles.tile, styles.plain, selected && styles.selected]}>
        {words ? (
          <Text style={styles.words} numberOfLines={5} adjustsFontSizeToFit>
            {words}
          </Text>
        ) : null}
      </View>
    );
  }
  if (typeof picture === "object" && "colour" in picture) {
    return <View style={[styles.tile, styles.swatch, { backgroundColor: picture.colour }, selected && styles.selected]} />;
  }
  return <Image testID="picture-photo" source={picture} style={[styles.tile, selected && styles.selected]} contentFit="cover" />;
}

const styles = StyleSheet.create({
  tile: { width: "100%", aspectRatio: 1, borderRadius: radius.photo, borderWidth: 3, borderColor: "transparent" },
  plain: { justifyContent: "flex-end", padding: 10, backgroundColor: colors.placeholder },
  swatch: { borderWidth: 1, borderColor: colors.line },
  selected: { borderWidth: 3, borderColor: colors.ink },
  words: { fontFamily: fonts.serifItalic, fontSize: 20, lineHeight: 22, color: colors.ink },
});
