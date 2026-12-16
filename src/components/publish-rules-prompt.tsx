import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { setRulesPublic } from "@/lib/rules";

/** W6: asks whether to publish my rules on my profile, with publishing as the encouraged choice. */
export function PublishRulesPrompt({ userId, onAnswered }: { userId: string; onAnswered: (published: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    setBusy(true);
    const result = await setRulesPublic(userId, true);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    onAnswered(true);
  }

  return (
    <View accessibilityRole="summary" style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Publish your rules?
      </Text>
      <Text style={styles.text}>
        Show your accepted rules on your profile so people can see your style. Your wardrobe and suggestions stay private, and you can
        change this any time in Settings.
      </Text>
      <FormError message={error} />
      <Button label="Publish my rules" onPress={publish} busy={busy} />
      <Button label="Keep them private" variant="secondary" onPress={() => onAnswered(false)} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16, borderRadius: radius.card, backgroundColor: colors.surface },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 26, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
});
