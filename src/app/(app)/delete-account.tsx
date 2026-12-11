import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";
import { deleteMyAccount, getDeletionBlockers } from "@/lib/account-deletion";
import { supabase } from "@/lib/supabase";

/** A5: Settings → Delete account. Explains what goes and what's kept, and what has to finish first. */
export default function DeleteAccountScreen() {
  const [blockers, setBlockers] = useState<string[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getDeletionBlockers().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setBlockers(result.ok ? result.value : null);
      }
    });
    return () => {
      current = false;
    };
  }, []);

  async function remove() {
    setBusy(true);
    setError(null);
    const result = await deleteMyAccount();
    if (!result.ok) {
      setBusy(false);
      return setError(result.message);
    }
    // The login is closed on the server; this clears it on this device, which shows the welcome screen.
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Delete account
        </Text>
        <Text style={styles.text}>
          Your profile, listings, saved pieces, offers and photos are removed, and you can&apos;t log in again. Orders and payments
          are kept for as long as the law requires, under &quot;Deleted account&quot;.
        </Text>
        {blockers === null && !error ? <ActivityIndicator color={colors.ink} /> : null}
        {blockers && blockers.length > 0 ? (
          <View style={styles.blockers}>
            <Text style={styles.heading}>Before you can delete your account</Text>
            {blockers.map((blocker) => (
              <Text key={blocker} style={styles.text}>
                {blocker}
              </Text>
            ))}
            <Text style={styles.muted}>Come back once these have finished.</Text>
          </View>
        ) : null}
        <FormError message={error} />
        {blockers && blockers.length === 0 ? (
          confirming ? (
            <>
              <Text style={styles.heading}>This can&apos;t be undone. Delete your account?</Text>
              <Button label="Delete my account" onPress={remove} busy={busy} />
              <Button label="Keep my account" variant="secondary" onPress={() => setConfirming(false)} />
            </>
          ) : (
            <Button label="Delete account" variant="secondary" onPress={() => setConfirming(true)} />
          )
        ) : null}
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
  heading: {
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  blockers: {
    gap: 8,
  },
});
