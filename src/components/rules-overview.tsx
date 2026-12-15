import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { PictureTile } from "@/components/picture-tile";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { rulePicture } from "@/lib/rule-pictures";
import { RULE_GROUPS, type RuleGroup, type StyleRule } from "@/lib/rules";

type RulesOverviewProps = {
  rules: StyleRule[];
  styleTags: string[];
  photos: string[];
  suggestLabel: string;
  suggesting: boolean;
  onSuggest: () => void;
  onOpen: (group: RuleGroup) => void;
};

const CARD_HEIGHT = 250;
const GAP = 12;

function headline(styleTags: string[]): string {
  if (styleTags.length === 0) {
    return "Your style, in rules.";
  }
  const text = styleTags.join(", ").toLowerCase();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** W4: the prototype's Rules overview. A big card for my look, then one card per group that opens its rules. */
export function RulesOverview({ rules, styleTags, photos, suggestLabel, suggesting, onSuggest, onOpen }: RulesOverviewProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const palette = rules.filter((rule) => rule.group === "Colours" && rule.swatch && !rule.suggested);
  const inGroup = (group: RuleGroup) => rules.filter((rule) => rule.group === group);
  const card = (group: RuleGroup, style?: object) => <GroupCard key={group} group={group} rules={inGroup(group)} onOpen={onOpen} style={style} />;

  const lead = (
    <View style={[styles.lead, isWide ? styles.leadWide : null]}>
      <View style={styles.leadTop}>
        <Text style={[styles.headline, !isWide && styles.headlinePhone]}>{headline(styleTags)}</Text>
        <View style={styles.leadActions}>
          <Pressable accessibilityRole="link" onPress={() => router.push("/fitting")} style={styles.outline}>
            <Text style={styles.outlineText}>Your Fitting · Edit</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: suggesting }}
            disabled={suggesting}
            onPress={onSuggest}
            style={[styles.outline, styles.filled]}
          >
            <Text style={[styles.outlineText, styles.filledText]}>{suggesting ? "Suggesting…" : suggestLabel}</Text>
          </Pressable>
        </View>
      </View>
      {palette.length > 0 ? (
        <View style={styles.palette}>
          {palette.slice(0, 6).map((rule) => (
            <View key={rule.id} style={[styles.paletteSwatch, { backgroundColor: rule.swatch ?? colors.placeholder }]}>
              <Text style={[styles.paletteName, { color: isDark(rule.swatch) ? colors.background : colors.ink }]} numberOfLines={1}>
                {rule.body}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {photos.length > 0 ? (
        <View style={styles.photos}>
          {photos.slice(0, 4).map((uri) => (
            <Image key={uri} source={{ uri }} contentFit="cover" style={styles.photo} />
          ))}
        </View>
      ) : null}
    </View>
  );

  if (!isWide) {
    return (
      <View style={styles.phone}>
        {lead}
        <View style={styles.phoneGrid}>
          {RULE_GROUPS.map((group) => card(group, group === "Occasions" ? styles.phoneFull : styles.phoneHalf))}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.wide}>
      <View style={styles.wideRow}>
        {lead}
        <View style={styles.quad}>{(["Colours", "Styles", "Fits", "Materials"] as const).map((group) => card(group, styles.quarter))}</View>
      </View>
      <View style={styles.wideRow}>
        {card("Patterns", styles.span1)}
        {card("Occasions", styles.span2)}
        {card("Nevers", styles.span1)}
      </View>
    </View>
  );
}

function isDark(hex: string | null): boolean {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return false;
  }
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
}

function GroupCard({ group, rules, onOpen, style }: { group: RuleGroup; rules: StyleRule[]; onOpen: (group: RuleGroup) => void; style?: object }) {
  const waiting = rules.filter((rule) => rule.suggested).length;
  const swatches = group === "Colours" ? rules.filter((rule) => rule.swatch).slice(0, 4) : [];
  const pictured = rules.flatMap((rule) => {
    const picture = rulePicture(rule);
    return picture === null ? [] : [{ rule, picture }];
  }).slice(0, 3);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={waiting > 0 ? `${group}, ${waiting} suggested` : group}
      onPress={() => onOpen(group)}
      style={[styles.card, group === "Nevers" && styles.nevers, style]}
    >
      {swatches.length > 0 ? (
        <View style={styles.swatches}>
          {swatches.map((rule) => (
            <View key={rule.id} style={[styles.swatch, { backgroundColor: rule.swatch ?? colors.placeholder }]} />
          ))}
        </View>
      ) : (
        <View style={styles.preview}>
          {rules.length === 0 ? <Text style={styles.nothing}>Nothing yet</Text> : null}
          {pictured.length > 0 ? (
            <View style={styles.thumbs}>
              {pictured.map(({ rule, picture }) => (
                <View key={rule.id} style={styles.thumb}>
                  <PictureTile picture={picture} />
                </View>
              ))}
            </View>
          ) : null}
          {rules.slice(0, pictured.length > 0 ? 1 : 3).map((rule) => (
            <View key={rule.id} style={styles.previewRow}>
              {group === "Nevers" ? <Text style={styles.cross}>×</Text> : null}
              <Text style={styles.previewText} numberOfLines={2}>
                {rule.body}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.cardFoot}>
        <Text style={styles.cardName}>{group}</Text>
        {waiting > 0 ? <Text style={styles.waiting}>{waiting} suggested</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wide: { gap: GAP },
  wideRow: { flexDirection: "row", gap: GAP },
  phone: { gap: GAP },
  phoneGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: GAP },
  phoneHalf: { width: "48.5%", height: 190 },
  phoneFull: { width: "100%", height: 190 },
  lead: { justifyContent: "space-between", gap: 14, padding: 24, borderRadius: 20, backgroundColor: colors.surface },
  leadWide: { flex: 2, height: CARD_HEIGHT * 2 + GAP },
  leadTop: { gap: 14 },
  headline: { fontFamily: fonts.serifItalic, fontSize: 68, lineHeight: 63, color: colors.ink },
  headlinePhone: { fontSize: 44, lineHeight: 42 },
  leadActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  outline: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  outlineText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  filled: { backgroundColor: colors.ink },
  filledText: { color: colors.background },
  palette: { flexDirection: "row", height: 70, borderRadius: 14, overflow: "hidden" },
  paletteSwatch: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 8, paddingVertical: 6 },
  paletteName: { fontFamily: fonts.body, fontSize: 11 },
  photos: { flexDirection: "row", gap: 8 },
  photo: { flex: 1, aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: colors.placeholder },
  quad: { flex: 2, flexDirection: "row", flexWrap: "wrap", gap: GAP },
  quarter: { width: "48%", flexGrow: 1, height: CARD_HEIGHT },
  span1: { flex: 1, height: CARD_HEIGHT },
  span2: { flex: 2, height: CARD_HEIGHT },
  card: { overflow: "hidden", borderRadius: 20, backgroundColor: colors.surface },
  nevers: { backgroundColor: "#F3DAD6" },
  swatches: { flex: 1, flexDirection: "row", flexWrap: "wrap" },
  swatch: { width: "50%", height: "50%" },
  preview: { flex: 1, gap: 8, paddingTop: 18, paddingHorizontal: 16, overflow: "hidden" },
  nothing: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  thumbs: { flexDirection: "row", gap: 6 },
  thumb: { width: "30%" },
  previewRow: { flexDirection: "row", gap: 8 },
  cross: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  previewText: { flex: 1, fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 24, color: colors.ink },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 14 },
  cardName: { fontFamily: fonts.serifItalic, fontSize: 28, lineHeight: 31, color: colors.ink },
  waiting: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.highlight,
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
  },
});
