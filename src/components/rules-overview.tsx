import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { EXAMPLE_OPACITY } from "@/components/example-tag";
import { EXAMPLE_NEVERS, EXAMPLE_PALETTE, EXAMPLE_RULE_PHOTOS, EXAMPLE_SWATCHES } from "@/constants/examples";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import type { FittingAnswers } from "@/lib/fitting";
import { groupPhotos, likedLooks } from "@/lib/rule-pictures";
import { type RuleGroup, type StyleRule } from "@/lib/rules";

type RulesOverviewProps = {
  rules: StyleRule[];
  styleTags: string[];
  photos: string[];
  answers: FittingAnswers;
  fittingDone: boolean;
  onOpen: (group: RuleGroup) => void;
};

const CARD_HEIGHT = 250;
const GAP = 12;
// Occasions is full width on phones, so it goes last and the half-width cards pair up.
const PHONE_ORDER: RuleGroup[] = ["Colours", "Styles", "Fits", "Materials", "Patterns", "Nevers", "Occasions"];
// How many photos each group's card shows, as in the prototype.
const SHOWN: Record<RuleGroup, number> = { Colours: 0, Styles: 2, Fits: 1, Materials: 1, Patterns: 1, Occasions: 3, Nevers: 0 };

function headline(styleTags: string[]): string {
  if (styleTags.length === 0) {
    return "Your Fitting";
  }
  const text = styleTags.join(", ").toLowerCase();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** W4: the prototype's Rules overview. A big card for my look, then one card per group that opens its rules. */
export function RulesOverview({ rules, styleTags, photos, answers, fittingDone, onOpen }: RulesOverviewProps) {
  const fittingAction = fittingDone ? "Edit" : "Start";
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const colours = rules.filter((rule) => rule.group === "Colours" && rule.swatch);
  const accepted = colours.filter((rule) => !rule.suggested);
  const palette = accepted.length > 0 ? accepted : colours;
  const leadPhotos = photos.length > 0 ? photos.map((uri) => ({ uri })) : likedLooks(answers);
  const inGroup = (group: RuleGroup) => rules.filter((rule) => rule.group === group);
  const card = (group: RuleGroup, style?: object) => (
    <GroupCard key={group} group={group} rules={inGroup(group)} answers={answers} onOpen={onOpen} style={style} />
  );

  const lead = (
    <View style={[styles.lead, isWide ? styles.leadWide : styles.leadPhone]}>
      <View style={styles.leadTop}>
        <Text style={[styles.headline, !isWide && styles.headlinePhone]}>{headline(styleTags)}</Text>
        {/* Start is filled to draw the eye before I've done the Fitting; Edit is outlined once I have. */}
        <Pressable accessibilityRole="link" onPress={() => router.push("/fitting")} style={[styles.outline, !fittingDone && styles.filled]}>
          <Text style={[styles.outlineText, !fittingDone && styles.filledText]}>
            {styleTags.length > 0 ? `Your Fitting · ${fittingAction}` : fittingAction}
          </Text>
        </Pressable>
      </View>
      {palette.length === 0 ? (
        <View testID="example-palette" style={[styles.palette, !isWide && styles.palettePhone, { opacity: EXAMPLE_OPACITY }]}>
          {EXAMPLE_PALETTE.map((swatch) => (
            <View key={swatch} style={[styles.paletteSwatch, { backgroundColor: swatch }]} />
          ))}
        </View>
      ) : (
        <View style={[styles.palette, !isWide && styles.palettePhone]}>
          {palette.slice(0, 6).map((rule) => (
            <View key={rule.id} style={[styles.paletteSwatch, { backgroundColor: rule.swatch ?? colors.placeholder }]}>
              <Text style={[styles.paletteName, { color: isDark(rule.swatch) ? colors.background : colors.ink }]} numberOfLines={1}>
                {rule.body}
              </Text>
            </View>
          ))}
        </View>
      )}
      {leadPhotos.length > 0 ? (
        <View style={styles.photos}>
          {leadPhotos.slice(0, 4).map((photo, index) => (
            <Image key={index} testID="lead-photo" source={photo} contentFit="cover" style={styles.photo} />
          ))}
        </View>
      ) : (
        <View testID="example-slots" style={[styles.photos, { opacity: EXAMPLE_OPACITY }]}>
          {[0, 1, 2, 3].map((slot) => (
            <View key={slot} style={styles.photo} />
          ))}
        </View>
      )}
    </View>
  );

  if (!isWide) {
    return (
      <View style={styles.phone}>
        {lead}
        <View style={styles.phoneGrid}>
          {PHONE_ORDER.map((group) => card(group, group === "Occasions" ? styles.phoneFull : styles.phoneHalf))}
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

type GroupCardProps = { group: RuleGroup; rules: StyleRule[]; answers: FittingAnswers; onOpen: (group: RuleGroup) => void; style?: object };

/** Before a group has anything, its card shows faded example slots in the prototype's layout, ready for photos. */
function ExampleMedia({ group }: { group: RuleGroup }) {
  if (group === "Nevers") {
    return (
      <View style={[styles.preview, { opacity: EXAMPLE_OPACITY }]}>
        {EXAMPLE_NEVERS.map((never) => (
          <View key={never} style={styles.previewRow}>
            <Text style={styles.cross}>×</Text>
            <Text style={styles.previewText} numberOfLines={2}>
              {never}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  if (group === "Colours") {
    return (
      <View style={[styles.swatches, { opacity: EXAMPLE_OPACITY }]}>
        {EXAMPLE_SWATCHES.map((swatch) => (
          <View key={swatch} style={[styles.swatch, { backgroundColor: swatch }]} />
        ))}
      </View>
    );
  }
  return (
    <View testID="example-slots" style={[styles.media, { opacity: EXAMPLE_OPACITY }]}>
      {EXAMPLE_RULE_PHOTOS[group].map((photo, index) => (
        <View key={index} style={[styles.mediaPhoto, styles.slot]}>
          {photo ? <Image source={photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
        </View>
      ))}
    </View>
  );
}

function GroupCard({ group, rules, answers, onOpen, style }: GroupCardProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const waiting = rules.filter((rule) => rule.suggested).length;
  const swatches = group === "Colours" ? rules.filter((rule) => rule.swatch).slice(0, 4) : [];
  const photos = groupPhotos(group, rules, answers).slice(0, SHOWN[group]);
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
      ) : photos.length > 0 ? (
        <View style={styles.media}>
          {photos.map((photo, index) => (
            <Image key={index} testID="group-photo" source={photo} contentFit="cover" style={styles.mediaPhoto} />
          ))}
        </View>
      ) : rules.length === 0 || group !== "Nevers" ? (
        // Outside Nevers, cards show pictures, never words. Without photos yet, faded slots wait for them.
        <ExampleMedia group={group} />
      ) : (
        <View style={styles.preview}>
          {rules.slice(0, 3).map((rule) => (
            <View key={rule.id} style={styles.previewRow}>
              {group === "Nevers" ? <Text style={styles.cross}>×</Text> : null}
              <Text style={styles.previewText} numberOfLines={2}>
                {rule.body}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={[styles.cardFoot, !isWide && styles.cardFootPhone]}>
        <Text style={[styles.cardName, !isWide && styles.cardNamePhone]} numberOfLines={1}>
          {group}
        </Text>
      </View>
      {waiting > 0 ? <Text style={styles.waiting}>{waiting} suggested</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wide: { gap: GAP },
  wideRow: { flexDirection: "row", gap: GAP },
  // The prototype's phone grid: 170 high cards, 8 apart.
  phone: { gap: 8 },
  phoneGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  phoneHalf: { width: "48.8%", height: 170, borderRadius: 16 },
  phoneFull: { width: "100%", height: 170, borderRadius: 16 },
  lead: { justifyContent: "space-between", gap: 14, padding: 24, borderRadius: 20, backgroundColor: colors.surface },
  leadWide: { flex: 2, height: CARD_HEIGHT * 2 + GAP },
  leadTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  headline: { flex: 1, fontFamily: fonts.serifItalic, fontSize: 68, lineHeight: 78, color: colors.ink },
  headlinePhone: { fontSize: 40, lineHeight: 44 },
  leadPhone: { padding: 16, borderRadius: 16 },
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
  palettePhone: { height: 44 },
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
  slot: { backgroundColor: colors.placeholder },
  media: { flex: 1, flexDirection: "row", gap: 3 },
  mediaPhoto: { flex: 1, height: "100%", backgroundColor: colors.placeholder },
  previewRow: { flexDirection: "row", gap: 8 },
  cross: { marginTop: 3, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  previewText: { flex: 1, fontFamily: fonts.serifItalic, fontSize: 17, lineHeight: 19, color: colors.ink },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 14 },
  cardFootPhone: { paddingTop: 8, paddingHorizontal: 12, paddingBottom: 10 },
  cardName: { ...italicRoom, flexShrink: 1, fontFamily: fonts.serifItalic, fontSize: 28, lineHeight: 31, color: colors.ink },
  cardNamePhone: { fontSize: 22, lineHeight: 25 },
  // Sits on the card's picture, so the group's name always has the full width.
  waiting: {
    position: "absolute",
    top: 8,
    right: 8,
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
