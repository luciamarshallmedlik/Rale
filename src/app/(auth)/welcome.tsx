import { Image } from "expo-image";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Logo } from "@/components/logo";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";

const PHOTOS = [
  require("../../../assets/images/welcome/welcome-1.jpg"),
  require("../../../assets/images/welcome/welcome-2.jpg"),
  require("../../../assets/images/welcome/welcome-3.jpg"),
  require("../../../assets/images/welcome/welcome-4.jpg"),
  require("../../../assets/images/welcome/welcome-5.jpg"),
  require("../../../assets/images/welcome/welcome-6.jpg"),
];

/** As in the prototype: photos, the logo, "Dress from what already exists", then Create account and Log in. Side by side on wide screens. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;

  const panel = (
    <View style={[styles.panel, isWide && styles.panelWide]}>
      <View style={styles.intro}>
        <Logo size={26} />
        <Text accessibilityRole="header" style={[styles.headline, isWide && styles.headlineWide]}>
          Dress from what already exists
        </Text>
      </View>
      <View style={styles.actions}>
        <Button label="Create account" onPress={() => router.push("/sign-up")} />
        <Button label="Log in" variant="secondary" onPress={() => router.push("/log-in")} />
      </View>
    </View>
  );

  if (isWide) {
    return (
      <View style={[styles.screen, styles.wide]}>
        <View style={styles.columns}>
          {[0, 1, 2].map((column) => (
            <View key={column} style={[styles.column, column === 1 && styles.columnLower]}>
              {PHOTOS.slice(column * 2, column * 2 + 2).map((photo, index) => (
                <Image key={index} source={photo} contentFit="cover" style={styles.columnPhoto} />
              ))}
            </View>
          ))}
        </View>
        {panel}
      </View>
    );
  }
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}
    >
      <View style={styles.grid}>
        {PHOTOS.map((photo, index) => (
          <Image key={index} source={photo} contentFit="cover" style={styles.photo} />
        ))}
      </View>
      {panel}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  wide: {
    flexDirection: "row",
    overflow: "hidden",
  },
  columns: {
    flex: 3,
    flexDirection: "row",
    gap: 12,
    padding: 12,
  },
  column: {
    flex: 1,
    gap: 12,
  },
  columnLower: {
    marginTop: 48,
  },
  columnPhoto: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: colors.placeholder,
  },
  content: {
    gap: 22,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  photo: {
    // Three across with two 6pt gaps between them.
    width: "31.5%",
    flexGrow: 1,
    aspectRatio: 3 / 4,
    borderRadius: radius.input,
    backgroundColor: colors.placeholder,
  },
  panel: {
    gap: 22,
  },
  panelWide: {
    flex: 2,
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 56,
  },
  intro: {
    gap: 18,
  },
  headline: {
    fontFamily: fonts.serifItalic,
    fontSize: 44,
    lineHeight: 44,
    color: colors.ink,
  },
  headlineWide: {
    fontSize: 64,
    lineHeight: 64,
  },
  actions: {
    gap: 8,
  },
});
