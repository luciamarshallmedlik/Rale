import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { type SellerKind, setSellerKind } from "@/lib/seller";
import { useSession } from "@/lib/session";

const CHOICES: { kind: SellerKind; title: string; detail: string }[] = [
  { kind: "individual", title: "An individual", detail: "Selling things from my own wardrobe." },
  {
    kind: "business",
    title: "A business",
    detail: "Buyers get 14 days to return for a change of mind, and your listings show “Business”.",
  },
];

/** S7: before selling for the first time, the seller says whether they're an individual or a business. */
export default function SellerKindScreen() {
  const { refreshProfile } = useSession();
  const confirming = useLocalSearchParams<{ confirm?: string }>().confirm === "1";
  const [kind, setKind] = useState<SellerKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!kind) {
      return setError("Choose one.");
    }
    setBusy(true);
    setError(null);
    const result = await setSellerKind(kind);
    if (!result.ok) {
      setBusy(false);
      return setError(result.message);
    }
    await refreshProfile();
    setBusy(false);
    router.replace("/sell");
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          {confirming ? "Confirm how you sell" : "How do you sell?"}
        </Text>
        <Text style={styles.text}>
          You&apos;re a business if you buy pieces to sell on, make pieces to sell, or sell regularly to make a profit. Clearing out your
          own wardrobe isn&apos;t a business, even if you sell a lot.
        </Text>
        {CHOICES.map((choice) => (
          <Pressable
            key={choice.kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: kind === choice.kind }}
            onPress={() => setKind(choice.kind)}
            style={[styles.choice, kind === choice.kind && styles.chosen]}
          >
            <Text style={styles.choiceTitle}>{choice.title}</Text>
            <Text style={styles.muted}>{choice.detail}</Text>
          </Pressable>
        ))}
        <Text style={styles.muted}>
          {confirming ? "RALE asked you to check this. Choose the one that's true now." : "You tell us once. If it changes later, contact us."}
        </Text>
        <FormError message={error} />
        <Button label="Continue" onPress={save} busy={busy} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  choice: {
    gap: 4,
    padding: 16,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  chosen: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  choiceTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
});
