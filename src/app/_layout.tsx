import {
  BricolageGrotesque_600SemiBold,
  useFonts,
} from "@expo-google-fonts/bricolage-grotesque";
import { Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { colors } from "@/constants/colors";
import { SessionProvider, useSession } from "@/lib/session";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ BricolageGrotesque_600SemiBold });

  if (fontError) {
    throw fontError;
  }
  if (!fontsLoaded) {
    return null;
  }

  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}

function RootNavigator() {
  const { session, profile, isLoading, loadError, refreshProfile } = useSession();

  if (isLoading) {
    return null;
  }
  if (loadError) {
    return (
      <View style={styles.errorScreen}>
        <Text style={styles.errorText}>{loadError}</Text>
        <Button label="Try again" onPress={refreshProfile} />
      </View>
    );
  }

  const signedIn = session !== null;
  const hasProfile = profile !== null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={signedIn && hasProfile}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !hasProfile}>
        <Stack.Screen name="finish-profile" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  errorScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  errorText: {
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
});
