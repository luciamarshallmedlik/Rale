import { useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { getRulesPublic, setRulesPublic } from "@/lib/rules";

/** W6: Settings → Privacy, where I publish my rules on my profile or keep them private. */
export function RulesPrivacySwitch({ userId }: { userId: string }) {
  const [rulesPublic, setRulesPublicState] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getRulesPublic(userId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setRulesPublicState(result.ok ? result.value : null);
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  async function change(next: boolean) {
    setError(null);
    setRulesPublicState(next);
    const result = await setRulesPublic(userId, next);
    if (!result.ok) {
      setRulesPublicState(!next);
      setError(result.message);
    }
  }

  return (
    <View>
      <View style={styles.row}>
        <Text style={styles.label}>Publish my rules on my profile</Text>
        <Switch
          accessibilityLabel="Publish my rules on my profile"
          value={rulesPublic ?? false}
          disabled={rulesPublic === null}
          onValueChange={change}
          trackColor={{ true: colors.ink }}
        />
      </View>
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, gap: 12 },
  label: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
});
