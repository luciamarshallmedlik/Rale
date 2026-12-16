import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/back-button";
import { colors, fonts, italicRoom } from "@/constants/theme";

type FormScreenProps = {
  title: string;
  showBack?: boolean;
  children: ReactNode;
};

export function FormScreen({ title, showBack = false, children }: FormScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {showBack ? <BackButton /> : null}
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  title: {
    ...italicRoom,
    marginBottom: 8,
    fontFamily: fonts.serifItalic,
    fontSize: 40,
    lineHeight: 44,
    color: colors.ink,
  },
});
