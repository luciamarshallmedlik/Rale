import { Image } from "expo-image";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Logo } from "@/components/logo";
import { colors, radius } from "@/constants/theme";

const PHOTOS = [
  require("../../../assets/images/welcome/welcome-1.jpg"),
  require("../../../assets/images/welcome/welcome-2.jpg"),
  require("../../../assets/images/welcome/welcome-3.jpg"),
  require("../../../assets/images/welcome/welcome-4.jpg"),
  require("../../../assets/images/welcome/welcome-5.jpg"),
  require("../../../assets/images/welcome/welcome-6.jpg"),
];

export default function Welcome() {
  const insets = useSafeAreaInsets();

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
      <Logo size={35} />
      <View style={styles.actions}>
        <Button label="Create account" onPress={() => router.push("/sign-up")} />
        <Button label="Log in" variant="secondary" onPress={() => router.push("/log-in")} />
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
  actions: {
    gap: 8,
  },
});
