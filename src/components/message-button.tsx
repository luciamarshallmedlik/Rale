import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { colors, fonts } from "@/constants/theme";
import { startConversation } from "@/lib/messages";

type Props = { about: { listingId: string } | { orderId: string }; label: string; asLink?: boolean };

/** Opens the conversation about a listing or order, starting it if needed. */
export function MessageButton({ about, label, asLink = false }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setBusy(true);
    setError(null);
    const result = await startConversation(about);
    setBusy(false);
    if (result.ok) {
      router.push(`/conversation/${result.value}`);
    } else {
      setError(result.message);
    }
  }

  return (
    <>
      {asLink ? (
        <Pressable accessibilityRole="link" onPress={open} disabled={busy} style={styles.link}>
          <Text style={styles.linkText}>{label}</Text>
        </Pressable>
      ) : (
        <Button label={label} variant="secondary" onPress={open} busy={busy} />
      )}
      <FormError message={error} />
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    minHeight: 32,
    justifyContent: "center",
  },
  linkText: {
    fontFamily: fonts.body,
    fontSize: 13,
    textDecorationLine: "underline",
    color: colors.ink,
  },
});
