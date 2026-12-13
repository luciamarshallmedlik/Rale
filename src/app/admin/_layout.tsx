import { type Href, router, Slot, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { getMyTeamRole, type TeamRole, TeamRoleContext } from "@/lib/admin";

type Section = { label: string; href: Href; adminOnly?: boolean };

// T2: the sections of the admin app. Each story adds its own.
const SECTIONS: Section[] = [
  { label: "Reports", href: "/admin/reports" },
  { label: "Removed and suspended", href: "/admin/removed" },
  { label: "Disputes", href: "/admin/disputes", adminOnly: true },
  { label: "Brands", href: "/admin/brands" },
  { label: "Brand verification", href: "/admin/brand-verification" },
  { label: "Trader status", href: "/admin/traders" },
  { label: "For you weights", href: "/admin/feed-weights", adminOnly: true },
  { label: "Campaigns", href: "/admin/campaigns", adminOnly: true },
  { label: "HMRC report", href: "/admin/hmrc-report", adminOnly: true },
  { label: "Team", href: "/admin/team" },
  { label: "Audit log", href: "/admin/audit-log", adminOnly: true },
];

type State = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; role: TeamRole | null };

/** T2: the admin app, on the web, for Moderators and Admins only. The server checks the role on every action. */
export default function AdminLayout() {
  const [state, setState] = useState<State>({ status: "loading" });
  const pathname = usePathname();

  useEffect(() => {
    let current = true;
    getMyTeamRole().then((result) => {
      if (current) {
        setState(result.ok ? { status: "loaded", role: result.value } : { status: "error", message: result.message });
      }
    });
    return () => {
      current = false;
    };
  }, []);

  if (Platform.OS !== "web") {
    return <Notice text="The admin app is on the web. Open RALE in a browser to use it." />;
  }
  if (state.status === "loading") {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  if (state.status === "error") {
    return (
      <View style={styles.centred}>
        <FormError message={state.message} />
      </View>
    );
  }
  if (!state.role) {
    return <Notice text="This page is for the RALE team." />;
  }
  const role = state.role;

  return (
    <TeamRoleContext value={role}>
      <View style={styles.screen}>
        <View accessibilityRole="navigation" style={styles.nav}>
          <Text style={styles.brand}>RALE admin</Text>
          <Text style={styles.role}>{role === "admin" ? "Admin" : "Moderator"}</Text>
          {SECTIONS.filter((section) => role === "admin" || !section.adminOnly).map((section) => {
            const active = pathname === section.href;
            return (
              <Pressable
                key={section.label}
                accessibilityRole="link"
                accessibilityState={{ selected: active }}
                onPress={() => router.push(section.href)}
                style={[styles.link, active && styles.linkActive]}
              >
                <Text style={styles.linkText}>{section.label}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="link" onPress={() => router.push("/")} style={styles.link}>
            <Text style={styles.muted}>Back to RALE</Text>
          </Pressable>
        </View>
        <View style={styles.main}>
          <Slot />
        </View>
      </View>
    </TeamRoleContext>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <View style={styles.centred}>
      <Text style={styles.linkText}>{text}</Text>
      <Pressable accessibilityRole="link" onPress={() => router.replace("/")}>
        <Text style={styles.muted}>Back to RALE</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: colors.background,
  },
  centred: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  nav: {
    width: 220,
    gap: 4,
    padding: 20,
    borderRightWidth: 1,
    borderRightColor: colors.line,
  },
  brand: {
    fontFamily: fonts.body,
    fontSize: 16,
    letterSpacing: 1,
    color: colors.ink,
  },
  role: {
    marginBottom: 16,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  link: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.input,
  },
  linkActive: {
    backgroundColor: colors.selected,
  },
  linkText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  main: {
    flex: 1,
  },
});
