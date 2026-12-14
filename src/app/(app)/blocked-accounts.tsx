import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";
import { type BlockedAccount, getBlockedAccounts, setBlocked } from "@/lib/messages";

/** A7: Settings → Privacy → Blocked accounts. */
export default function BlockedAccountsScreen() {
  const [accounts, setAccounts] = useState<BlockedAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getBlockedAccounts().then((result) => {
        if (current) {
          setError(result.ok ? null : result.message);
          setAccounts(result.ok ? result.value : []);
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  async function unblock(account: BlockedAccount) {
    setBusyId(account.id);
    setError(null);
    const result = await setBlocked(account.id, false);
    setBusyId(null);
    if (!result.ok) {
      return setError(result.message);
    }
    setAccounts((previous) => previous?.filter((other) => other.id !== account.id) ?? null);
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Blocked accounts
        </Text>
        <Text style={styles.muted}>
          People you block can&apos;t see your profile or listings, message you or make offers. They aren&apos;t told.
        </Text>
        <FormError message={error} />
        {accounts === null ? <ActivityIndicator color={colors.ink} /> : null}
        {accounts?.length === 0 ? <Text style={styles.text}>You haven&apos;t blocked anyone.</Text> : null}
        {accounts?.map((account) => (
          <View key={account.id} style={styles.row}>
            <Avatar path={account.avatar_path} name={account.display_name} size={44} />
            <View style={styles.names}>
              <Text style={styles.text}>{account.display_name}</Text>
              <Text style={styles.muted}>@{account.username}</Text>
            </View>
            <Button
              label="Unblock"
              variant="secondary"
              onPress={() => unblock(account)}
              busy={busyId === account.id}
            />
          </View>
        ))}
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  names: {
    flex: 1,
    gap: 2,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
