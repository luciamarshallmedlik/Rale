import { StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Grid } from "@/components/grid";
import { RuleTile } from "@/components/rule-tile";
import { colors, fonts, WIDE_SCREEN } from "@/constants/theme";
import { RULE_GROUPS, type StyleRule } from "@/lib/rules";

/** W6: someone's published rules, by group, as pictures. */
export function PublishedRules({ rules }: { rules: StyleRule[] }) {
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 6 : 3;
  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Rules</Text>
      {RULE_GROUPS.filter((group) => rules.some((rule) => rule.group === group)).map((group) => (
        <View key={group} style={styles.group}>
          <Text style={styles.groupName}>{group}</Text>
          <Grid columns={columns} gap={10} rowGap={14}>
            {rules
              .filter((rule) => rule.group === group)
              .map((rule) => (
                <RuleTile key={rule.id} rule={rule} />
              ))}
          </Grid>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 14 },
  heading: { fontFamily: fonts.body, fontSize: 18, color: colors.ink },
  group: { gap: 8 },
  groupName: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, textTransform: "uppercase", letterSpacing: 1 },
});
