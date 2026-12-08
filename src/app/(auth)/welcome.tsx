import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/button";
import { Logo } from "@/components/logo";
import { colors } from "@/constants/colors";

export default function Welcome() {
  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <Logo size={48} />
      </View>
      <View style={styles.actions}>
        <Button label="Create account" onPress={() => router.push("/sign-up")} />
        <Button label="Log in" variant="secondary" onPress={() => router.push("/log-in")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: colors.background,
  },
  logo: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: {
    gap: 12,
    paddingBottom: 24,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
});
