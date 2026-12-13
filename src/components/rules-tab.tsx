import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PublishRulesPrompt } from "@/components/publish-rules-prompt";
import { colors, fonts, radius } from "@/constants/theme";
import {
  acceptRule,
  addRule,
  deleteRule,
  editRule,
  getRules,
  getRulesPublic,
  MAX_RULE_LENGTH,
  RULE_GROUPS,
  type RuleGroup,
  type StyleRule,
  suggestRules,
} from "@/lib/rules";

type Outcome = { ok: true } | { ok: false; message: string };

/** W4: my rules by group. Suggestions wait for me to accept them; I can edit or delete any rule and add my own. */
export function RulesTab({ userId }: { userId: string }) {
  const [rules, setRules] = useState<StyleRule[] | null>(null);
  const [rulesPublic, setRulesPublicState] = useState(true);
  const [asking, setAsking] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback((result: Awaited<ReturnType<typeof getRules>>) => {
    setError(result.ok ? null : result.message);
    setRules(result.ok ? result.value : []);
  }, []);
  const load = async () => show(await getRules());

  useEffect(() => {
    let current = true;
    getRules().then((result) => current && show(result));
    getRulesPublic(userId).then((result) => current && result.ok && setRulesPublicState(result.value));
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
    await run(suggestRules);
    setSuggesting(false);
  }

  if (!rules) {
    return <ActivityIndicator color={colors.ink} />;
  }
  return (
    <View style={styles.box}>
      {rules.length === 0 ? <Text style={styles.muted}>Take the Fitting and RALE will suggest rules that suit you. You can add your own too.</Text> : null}
      <View style={styles.row}>
        <View style={styles.half}>
          <Button label={rules.some((rule) => rule.suggested) ? "Suggest again" : "Suggest rules"} onPress={suggest} busy={suggesting} />
        </View>
        <View style={styles.half}>
          <Button label="Your Fitting" variant="secondary" onPress={() => router.push("/fitting")} />
        </View>
      </View>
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
      {RULE_GROUPS.map((group) => (
        <Group key={group} group={group} rules={rules.filter((rule) => rule.group === group)} run={run} accept={accept} />
      ))}
    </View>
  );
}

type RuleProps = { run: (action: () => Promise<Outcome>) => Promise<boolean>; accept: (id: string) => Promise<Outcome> };

function Group({ group, rules, run, accept }: { group: RuleGroup; rules: StyleRule[] } & RuleProps) {
  const [adding, setAdding] = useState("");
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.heading}>
        {group}
      </Text>
      {rules.map((rule) => (
        <RuleRow key={rule.id} rule={rule} run={run} accept={accept} />
      ))}
      <View style={styles.addRow}>
        <TextInput
          accessibilityLabel={`Add a rule to ${group}`}
          value={adding}
          onChangeText={setAdding}
          maxLength={MAX_RULE_LENGTH}
          placeholder="Add your own"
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

function RuleRow({ rule, run, accept }: { rule: StyleRule } & RuleProps) {
  const [editing, setEditing] = useState<string | null>(null);

  if (editing !== null) {
    return (
      <View style={styles.addRow}>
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
    <View style={[styles.rule, rule.suggested && styles.suggested]}>
      {rule.swatch ? <View style={[styles.swatch, { backgroundColor: rule.swatch }]} /> : null}
      <View style={styles.ruleText}>
        <Text style={styles.body}>{rule.body}</Text>
        {rule.suggested ? <Text style={styles.label}>Suggested</Text> : null}
      </View>
      {rule.suggested ? <Action label="Accept" a11y={`Accept ${rule.body}`} onPress={() => run(() => accept(rule.id))} /> : null}
      <Action label="Edit" a11y={`Edit ${rule.body}`} onPress={() => setEditing(rule.body)} />
      <Action label="×" a11y={`Delete ${rule.body}`} onPress={() => run(() => deleteRule(rule.id))} />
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
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  group: { gap: 8 },
  heading: { fontFamily: fonts.serifItalic, fontSize: 26, color: colors.ink },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  suggested: { borderWidth: 1, borderColor: colors.line, borderStyle: "dashed", backgroundColor: colors.background },
  swatch: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line },
  ruleText: { flex: 1, gap: 2 },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  label: { fontFamily: fonts.body, fontSize: 11, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
  action: { minHeight: 32, minWidth: 32, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  actionText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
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
