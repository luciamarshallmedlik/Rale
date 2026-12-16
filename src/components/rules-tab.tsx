import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Grid } from "@/components/grid";
import { MyOccasions } from "@/components/my-occasions";
import { PublishRulesPrompt } from "@/components/publish-rules-prompt";
import { RuleArticle } from "@/components/rule-article";
import { RuleTile } from "@/components/rule-tile";
import { RulesOverview } from "@/components/rules-overview";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  acceptRule,
  addRule,
  deleteRule,
  editRule,
  getRules,
  getRulesPublic,
  MAX_RULE_LENGTH,
  NOTHING_TO_SUGGEST,
  type RuleGroup,
  type StyleRule,
  suggestRules,
} from "@/lib/rules";
import { type FittingAnswers, getMyFitting } from "@/lib/fitting";
import { fittingPhotos, rulePictures } from "@/lib/rule-pictures";
import { useSession } from "@/lib/session";

type Outcome = { ok: true } | { ok: false; message: string };

/** W4: my rules by group. Suggestions wait for me to accept them; I can edit or delete any rule and add my own. */
export function RulesTab({ userId, photos }: { userId: string; photos: string[] }) {
  const styleTags = useSession().profile?.style_tags ?? [];
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [rules, setRules] = useState<StyleRule[] | null>(null);
  const [open, setOpen] = useState<RuleGroup | null>(null);
  const [rulesPublic, setRulesPublicState] = useState(true);
  const [asking, setAsking] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<FittingAnswers>({});

  const show = useCallback((result: Awaited<ReturnType<typeof getRules>>) => {
    setError(result.ok ? null : result.message);
    setRules(result.ok ? result.value : []);
  }, []);
  const load = async () => show(await getRules());

  useEffect(() => {
    let current = true;
    getRules().then((result) => current && show(result));
    getRulesPublic(userId).then((result) => current && result.ok && setRulesPublicState(result.value));
    getMyFitting().then((result) => current && result.ok && setAnswers(result.value?.answers ?? {}));
    return () => {
      current = false;
    };
  }, [show, userId]);

  // W6: each time I accept a rule while my rules are private, I'm asked whether to publish them.
  async function accept(id: string): Promise<Outcome> {
    const result = await acceptRule(id);
    if (result.ok && !rulesPublic) {
      setAsking(true);
    }
    return result;
  }

  async function run(action: () => Promise<Outcome>) {
    setError(null);
    const result = await action();
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    await load();
    return true;
  }

  async function suggest() {
    setSuggesting(true);
    await run(async () => {
      const result = await suggestRules();
      return result.ok && result.value === 0 ? { ok: false, message: NOTHING_TO_SUGGEST } : result;
    });
    setSuggesting(false);
  }

  if (!rules) {
    return <ActivityIndicator color={colors.ink} />;
  }
  return (
    <View style={styles.box}>
      {open === null && rules.length === 0 ? (
        <Text style={styles.muted}>Take the Fitting and RALE will suggest rules that suit you. You can add your own too.</Text>
      ) : null}
      <FormError message={error} />
      {asking ? (
        <PublishRulesPrompt
          userId={userId}
          onAnswered={(published) => {
            setAsking(false);
            setRulesPublicState(published);
          }}
        />
      ) : null}
      {open === null ? (
        <RulesOverview
          rules={rules}
          styleTags={styleTags}
          photos={photos}
          answers={answers}
          suggestLabel={rules.some((rule) => rule.suggested) ? "Suggest again" : "Suggest rules"}
          suggesting={suggesting}
          onSuggest={suggest}
          onOpen={setOpen}
        />
      ) : (
        <View style={styles.detail}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to rules" onPress={() => setOpen(null)} style={styles.back}>
            <Text style={styles.backText}>‹ Rules</Text>
          </Pressable>
          <Group group={open} rules={rules.filter((rule) => rule.group === open)} answers={answers} run={run} accept={accept} isWide={isWide} />
        </View>
      )}
    </View>
  );
}

type RuleProps = { run: (action: () => Promise<Outcome>) => Promise<boolean>; accept: (id: string) => Promise<Outcome> };

// Nevers stay as crossed tiles; every other group's page lists its rules as numbered cards, as in the prototype.
const AS_TILES: RuleGroup[] = ["Nevers"];

type GroupProps = { group: RuleGroup; rules: StyleRule[]; answers: FittingAnswers; isWide: boolean } & RuleProps;

function Group({ group, rules, answers, run, accept, isWide }: GroupProps) {
  const [adding, setAdding] = useState("");
  const photos = fittingPhotos(group, answers);
  const palette = group === "Colours" ? rules.filter((rule) => rule.swatch) : [];
  return (
    <View style={styles.group}>
      <View style={[styles.headingRow, isWide && styles.headingRowWide]}>
        <Text accessibilityRole="header" style={[styles.heading, isWide && styles.headingWide]}>
          {group}
        </Text>
        {palette.length > 0 ? (
          <View style={[styles.palette, isWide && styles.paletteWide]}>
            {palette.map((rule) => (
              <View key={rule.id} style={[styles.paletteSwatch, { backgroundColor: rule.swatch ?? colors.placeholder }]} />
            ))}
          </View>
        ) : null}
      </View>
      {group === "Occasions" ? <MyOccasions /> : null}
      {AS_TILES.includes(group) ? (
        <Grid columns={isWide ? 5 : 2} gap={12} rowGap={18}>
          {rules.map((rule) => (
            <RuleCard key={rule.id} rule={rule} run={run} accept={accept} />
          ))}
        </Grid>
      ) : (
        <View style={styles.articles}>
          {rules.map((rule, index) => (
            <RuleArticle key={rule.id} rule={rule} number={index + 1} pictures={rulePictures(rule, index, photos)} isWide={isWide}>
              <RuleControls rule={rule} run={run} accept={accept} />
            </RuleArticle>
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextInput
          accessibilityLabel={`Add a rule to ${group}`}
          value={adding}
          onChangeText={setAdding}
          maxLength={MAX_RULE_LENGTH}
          placeholder={`+ Add a rule to ${group}`}
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add to ${group}`}
          disabled={adding.trim() === ""}
          onPress={async () => (await run(() => addRule(group, adding))) && setAdding("")}
          style={[styles.small, adding.trim() === "" && styles.disabled]}
        >
          <Text style={styles.smallText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A never as a crossed picture, with its controls below. */
function RuleCard({ rule, run, accept }: { rule: StyleRule } & RuleProps) {
  return (
    <View style={[styles.rule, rule.suggested && styles.suggested]}>
      <RuleTile rule={rule} />
      {rule.suggested ? <Text style={styles.label}>Suggested</Text> : null}
      <RuleControls rule={rule} run={run} accept={accept} />
    </View>
  );
}

/** Accept, Edit and Delete, or the edit box while I change the rule's words. */
function RuleControls({ rule, run, accept }: { rule: StyleRule } & RuleProps) {
  const [editing, setEditing] = useState<string | null>(null);

  if (editing !== null) {
    return (
      <View style={styles.editing}>
        <TextInput accessibilityLabel={`Edit ${rule.body}`} value={editing} onChangeText={setEditing} maxLength={MAX_RULE_LENGTH} style={styles.input} autoFocus />
        <Pressable
          accessibilityRole="button"
          disabled={editing.trim() === ""}
          onPress={async () => (await run(() => editRule(rule.id, editing))) && setEditing(null)}
          style={[styles.small, editing.trim() === "" && styles.disabled]}
        >
          <Text style={styles.smallText}>Save</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.actions}>
      {rule.suggested ? <Action label="Accept" a11y={`Accept ${rule.body}`} onPress={() => run(() => accept(rule.id))} /> : null}
      <Action label="Edit" a11y={`Edit ${rule.body}`} onPress={() => setEditing(rule.body)} />
      <Action label="Delete" a11y={`Delete ${rule.body}`} onPress={() => run(() => deleteRule(rule.id))} />
    </View>
  );
}

function Action({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.action}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 14 },
  muted: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  detail: { gap: 16 },
  back: { alignSelf: "flex-start", minHeight: 38, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
  backText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  group: { gap: 14 },
  headingRow: { gap: 14 },
  headingRowWide: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 24 },
  palette: { flexDirection: "row", height: 56, borderRadius: 16, overflow: "hidden" },
  paletteWide: { width: 420, height: 64 },
  paletteSwatch: { flex: 1 },
  articles: { gap: 12 },
  heading: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 56, lineHeight: 64, color: colors.ink },
  headingWide: { fontSize: 84, lineHeight: 76 },
  rule: { gap: 4 },
  suggested: { opacity: 0.75 },
  actions: { flexDirection: "row", flexWrap: "wrap", marginLeft: -8 },
  editing: { gap: 8 },
  label: { fontFamily: fonts.body, fontSize: 11, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
  action: { minHeight: 32, minWidth: 32, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  actionText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  addRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    padding: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#BDB5A8",
    borderRadius: 22,
  },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  small: { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.ink, justifyContent: "center" },
  smallText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  disabled: { opacity: 0.4 },
});
