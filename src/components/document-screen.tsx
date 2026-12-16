import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { colors, fonts, italicRoom } from "@/constants/theme";

type DocumentScreenProps = {
  title: string;
  intro: string;
  updated?: string;
  related?: { label: string; href: Href };
  children: ReactNode;
};

/** A long page of text: the Terms, Privacy policy and Help centre. Opens signed in or out, so it has no tab bar header. */
export function DocumentScreen({ title, intro, updated, related, children }: DocumentScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 24 }]}>
      <BackButton />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {updated ? <Text style={styles.muted}>Last updated {updated}</Text> : null}
      <Text style={styles.text}>{intro}</Text>
      {related ? (
        <Text accessibilityRole="link" onPress={() => router.push(related.href)} style={styles.link}>
          {related.label}
        </Text>
      ) : null}
      {children}
    </ScrollView>
  );
}

export function DocumentSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        {heading}
      </Text>
      {children}
    </View>
  );
}

export function Paragraph({ children }: { children: string }) {
  return <Text style={styles.text}>{children}</Text>;
}

export function Question({ children }: { children: string }) {
  return <Text style={styles.question}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingBottom: 48,
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 40,
    lineHeight: 44,
    color: colors.ink,
  },
  section: {
    gap: 8,
    marginTop: 12,
  },
  heading: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    lineHeight: 28,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  question: {
    marginTop: 6,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 23,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  link: {
    alignSelf: "flex-start",
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
