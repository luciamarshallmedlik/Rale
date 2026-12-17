import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { checkFit, type FitCheck } from "@/lib/fit-check";
import { getOccasions, type Occasion } from "@/lib/occasions";
import { getRules } from "@/lib/rules";

type Stage =
  | { name: "closed" }
  | { name: "loading" }
  | { name: "no_rules" }
  | { name: "ask" }
  | { name: "occasions"; occasions: Occasion[] }
  | { name: "checking" }
  | { name: "result"; checks: FitCheck[]; occasion: string | null };

const VERDICT_LABELS = { yes: "Yes", maybe: "Maybe", no: "No" } as const;
const VERDICT_COLOURS = { yes: colors.highlight, maybe: "#EBD58A", no: "#E9C3BF" } as const;

/** W7: "Does this fit my wardrobe?" on a listing, answered for each rule group from my accepted rules. */
export function FitCheckPanel({ listingId }: { listingId: string }) {
  const [stage, setStage] = useState<Stage>({ name: "closed" });
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setError(null);
    setStage({ name: "loading" });
    const rules = await getRules();
    if (!rules.ok) {
      setError(rules.message);
      return setStage({ name: "closed" });
    }
    setStage(rules.value.some((rule) => !rule.suggested) ? { name: "ask" } : { name: "no_rules" });
  }

  async function chooseMoment() {
    setError(null);
    setStage({ name: "loading" });
    const occasions = await getOccasions();
    if (!occasions.ok) {
      setError(occasions.message);
      return setStage({ name: "ask" });
    }
    setStage({ name: "occasions", occasions: occasions.value });
  }

  async function check(occasion: Occasion | null) {
    setError(null);
    setStage({ name: "checking" });
    const result = await checkFit(listingId, occasion?.id ?? null);
    if (!result.ok) {
      setError(result.message);
      return setStage({ name: "ask" });
    }
    setStage({ name: "result", checks: result.value, occasion: occasion?.name ?? null });
  }

  if (stage.name === "closed") {
    return (
      <>
        <Pressable accessibilityRole="button" accessibilityLabel="Does this fit my wardrobe?" onPress={open} style={styles.opener}>
          <Icon name="hanger" size={20} color={colors.ink} />
          <Text style={styles.openerLabel}>Does this fit my wardrobe?</Text>
          <Icon name="arrowRight" size={18} color={colors.ink} />
        </Pressable>
        <FormError message={error} />
      </>
    );
  }
  return (
    <View style={styles.card}>
      {stage.name === "loading" || stage.name === "checking" ? (
        <View style={styles.row}>
          <ActivityIndicator color={colors.ink} />
          {stage.name === "checking" ? <Text style={styles.text}>Checking against your rules</Text> : null}
        </View>
      ) : null}
      {stage.name === "no_rules" ? (
        <>
          <Text style={styles.text}>Take Your Fitting so we know your style, then accept the rules that feel like you.</Text>
          <Button label="Take Your Fitting" onPress={() => router.push("/fitting")} />
        </>
      ) : null}
      {stage.name === "ask" ? (
        <>
          <Text style={styles.question}>Is this for one moment, or for your everyday wardrobe?</Text>
          <View style={styles.chips}>
            <Chip label="One moment" selected={false} onPress={chooseMoment} />
            <Chip label="Everyday wardrobe" selected={false} onPress={() => check(null)} />
          </View>
        </>
      ) : null}
      {stage.name === "occasions" ? (
        <>
          <Text style={styles.question}>Which occasion?</Text>
          {stage.occasions.length === 0 ? (
            <Text style={styles.text}>You haven&apos;t made any occasions yet. Make one in Shop, then check again.</Text>
          ) : (
            <View style={styles.chips}>
              {stage.occasions.map((occasion) => (
                <Chip key={occasion.id} label={occasion.name} selected={false} onPress={() => check(occasion)} />
              ))}
            </View>
          )}
        </>
      ) : null}
      {stage.name === "result" ? (
        <>
          <Text accessibilityRole="header" style={styles.question}>
            {stage.occasion ? `How it fits ${stage.occasion}` : "How it fits your wardrobe"}
          </Text>
          {stage.checks.map((check) => (
            <View key={check.group} style={styles.check}>
              <View style={styles.checkHead}>
                <Text style={styles.group}>{check.group}</Text>
                <Text style={[styles.verdict, { backgroundColor: VERDICT_COLOURS[check.verdict] }]}>{VERDICT_LABELS[check.verdict]}</Text>
              </View>
              <Text style={styles.text}>{check.why}</Text>
            </View>
          ))}
          <Text style={styles.note}>Based only on the rules you&apos;ve accepted.</Text>
        </>
      ) : null}
      <FormError message={error} />
      <Pressable accessibilityRole="button" onPress={() => setStage({ name: "closed" })}>
        <Text style={styles.close}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  opener: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, paddingHorizontal: 20, borderRadius: radius.card, backgroundColor: colors.surface },
  openerLabel: { flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  card: { gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  question: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 24, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  check: { gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  checkHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  group: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  verdict: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  note: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  close: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, textDecorationLine: "underline" },
});
