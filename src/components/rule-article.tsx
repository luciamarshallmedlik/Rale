import { Fragment, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PictureTile } from "@/components/picture-tile";
import { colors, fonts, italicRoom } from "@/constants/theme";
import type { Picture } from "@/lib/fitting";
import type { StyleRule } from "@/lib/rules";

type Props = { rule: StyleRule; number: number; pictures: Picture[]; isWide: boolean; children: ReactNode };

/** W4: a rule on its group's page, as in the prototype: numbered, in large words, how to wear it, and pictures. */
export function RuleArticle({ rule, number, pictures, isWide, children }: Props) {
  return (
    <View style={[styles.article, isWide && styles.articleWide]}>
      <View style={[styles.words, isWide && pictures.length > 0 && styles.wordsWide]}>
        <Text style={styles.number}>
          {String(number).padStart(2, "0")}
          {rule.suggested ? "  ·  SUGGESTED" : ""}
        </Text>
        <Text style={[styles.title, !isWide && styles.titlePhone]}>{rule.body}</Text>
        {rule.detail ? <Text style={styles.detail}>{rule.detail}</Text> : null}
        {children}
      </View>
      {pictures.length > 0 ? (
        <View style={[styles.pictures, isWide && styles.picturesWide]}>
          {pictures.map((picture, index) => (
            <Fragment key={index}>
              {index > 0 ? <Text style={styles.plus}>+</Text> : null}
              <View style={styles.picture}>
                <PictureTile picture={picture} />
              </View>
            </Fragment>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  article: { gap: 20, padding: 22, borderRadius: 22, backgroundColor: colors.surface },
  articleWide: { flexDirection: "row", alignItems: "center", gap: 36, padding: 26 },
  words: { gap: 8 },
  wordsWide: { flex: 5 },
  number: { fontFamily: fonts.body, fontSize: 12, letterSpacing: 1.4, color: colors.muted },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 38, lineHeight: 44, color: colors.ink },
  titlePhone: { fontSize: 30, lineHeight: 31 },
  detail: { maxWidth: 440, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: "#3E3A35" },
  pictures: { flexDirection: "row", alignItems: "center", gap: 10 },
  picturesWide: { flex: 7 },
  picture: { flex: 1, minWidth: 0, maxWidth: 220 },
  plus: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 30, color: "#9A948A" },
});
