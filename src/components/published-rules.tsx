import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { getPublishedRules, RULE_GROUPS, type StyleRule } from "@/lib/rules";

/** W6: someone's published rules on their profile, by group. Shows nothing if they keep them private. */
export function PublishedRules({ ownerId }: { ownerId: string }) {
  const [rules, setRules] = useState<StyleRule[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getPublishedRules(ownerId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setRules(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [ownerId]);

  if (error) {
    return <FormError message={error} />;
  }
  if (rules.length === 0) {
    return null;
  }
  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Rules</Text>
      {RULE_GROUPS.filter((group) => rules.some((rule) => rule.group === group)).map((group) => (
        <View key={group} style={styles.group}>
          <Text style={styles.groupName}>{group}</Text>
          <View style={styles.chips}>
            {rules
              .filter((rule) => rule.group === group)
              .map((rule) => (
                <View key={rule.id} style={styles.chip}>
                  {rule.swatch ? <View style={[styles.swatch, { backgroundColor: rule.swatch }]} /> : null}
                  <Text style={styles.chipText}>{rule.body}</Text>
                </View>
              ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  heading: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  group: { gap: 6 },
  groupName: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  swatch: { width: 14, height: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
});
