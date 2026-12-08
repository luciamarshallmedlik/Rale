import { ScrollView, StyleSheet, Text } from "react-native";

import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";

/** Stands in for a main section until its story is built, so the navigation is complete. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.text}>This part of RALE is coming soon.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  title: {
    paddingHorizontal: 16,
    paddingTop: 8,
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    color: colors.ink,
  },
  text: {
    paddingHorizontal: 16,
    paddingTop: 8,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
});
