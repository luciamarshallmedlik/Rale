import { type Href, router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { NotificationSwitches } from "@/components/notification-switches";
import { PageHeader } from "@/components/page-header";
import { RulesPrivacySwitch } from "@/components/rules-privacy-switch";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { creatorPath } from "@/lib/creator-link";

// A4, in the prototype's groups. Privacy also holds the switch for publishing my rules (W6), and Notifications has a switch for each type I can turn off (N1). Rows for the connected inbox are added
// with its story.
const SECTIONS: { title: string; rows: { label: string; href: Href }[] }[] = [
  {
    title: "Account",
    rows: [
      { label: "Name, email and password", href: "/account" },
      { label: "Addresses", href: "/addresses" },
      { label: "Brand verification", href: "/brand-verification" },
      { label: "Delete account", href: "/delete-account" },
    ],
  },
  {
    title: "Style",
    rows: [{ label: "Your Fitting", href: "/fitting" }],
  },
  {
    title: "Money",
    rows: [
      { label: "Payouts", href: "/payouts" },
      { label: "Payment methods", href: "/payment-methods" },
    ],
  },
  {
    title: "Privacy",
    rows: [
      { label: "Blocked accounts", href: "/blocked-accounts" },
      { label: "Download my data", href: "/my-data" },
    ],
  },
  {
    title: "Help",
    rows: [
      { label: "Help centre", href: "/help" },
      { label: "Terms and privacy", href: "/terms" },
    ],
  },
];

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
      <PageHeader showBack />
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Settings
        </Text>
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="My profile"
            onPress={() => router.push(creatorPath(profile))}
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
        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.list}>
              {section.rows.map((row) => (
                <Pressable key={row.label} accessibilityRole="link" accessibilityLabel={row.label} onPress={() => router.push(row.href)} style={styles.listRow}>
                  <Text style={styles.listLabel}>{row.label}</Text>
                  <Text style={styles.listLabel}>›</Text>
                </Pressable>
              ))}
              {section.title === "Privacy" ? <RulesPrivacySwitch userId={profile.id} /> : null}
            </View>
          </View>
        ))}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          <View style={styles.list}>
            <NotificationSwitches />
          </View>
        </View>
        <FormError message={error} />
        <Button label="Log out" variant="secondary" onPress={logOut} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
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
    maxWidth: 600,
    alignSelf: "center",
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 44,
    lineHeight: 50,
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
    ...italicRoom,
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
