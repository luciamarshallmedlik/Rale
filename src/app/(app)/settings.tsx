import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

export default function Settings() {
  const { profile } = useSession();
  const [error, setError] = useState<string | null>(null);

  async function logOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Log out failed", signOutError);
      setError("We couldn't log you out. Try again.");
    }
  }

  if (!profile) {
    return null;
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Settings
        </Text>
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="My profile"
            onPress={() => router.push(`/profile/${profile.username}`)}
            style={styles.identity}
          >
            <Avatar path={profile.avatar_path} name={profile.display_name} size={56} />
            <View style={styles.names}>
              <Text style={styles.name}>{profile.display_name}</Text>
              <Text style={styles.username}>@{profile.username}</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            onPress={() => router.push("/edit-profile")}
            style={styles.edit}
          >
            <Text style={styles.editLabel}>Edit</Text>
          </Pressable>
        </View>
        <View style={styles.list}>
          <Pressable accessibilityRole="link" accessibilityLabel="Payouts" onPress={() => router.push("/payouts")} style={styles.listRow}>
            <Text style={styles.listLabel}>Payouts</Text>
            <Text style={styles.listLabel}>›</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Blocked accounts"
            onPress={() => router.push("/blocked-accounts")}
            style={styles.listRow}
          >
            <Text style={styles.listLabel}>Blocked accounts</Text>
            <Text style={styles.listLabel}>›</Text>
          </Pressable>
        </View>
        <FormError message={error} />
        <Button label="Log out" variant="secondary" onPress={logOut} />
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
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 560,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    color: colors.ink,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  names: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    color: colors.ink,
  },
  username: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  edit: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  editLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  list: {
    overflow: "hidden",
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  listRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  listLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
});
