import { InstrumentSerif_400Regular_Italic } from "@expo-google-fonts/instrument-serif";
import { TenorSans_400Regular } from "@expo-google-fonts/tenor-sans";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { colors, fonts } from "@/constants/theme";
import { SessionProvider, useSession } from "@/lib/session";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSerif_400Regular_Italic,
    TenorSans_400Regular,
    [fonts.body]: require("../../assets/fonts/ClashDisplay-Medium.ttf"),
  });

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
        <Stack.Screen name="capture" options={{ gestureEnabled: false }} />
        <Stack.Screen name="drafts" />
        <Stack.Screen name="fitting" />
        <Stack.Screen name="wardrobe-drafts" />
        <Stack.Screen name="wardrobe-piece/[id]" />
        <Stack.Screen name="create-outfit" options={{ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }} />
        <Stack.Screen name="edit-listing/[id]" />
        <Stack.Screen name="admin" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !hasProfile}>
        <Stack.Screen name="finish-profile" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="reset-password" />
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
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
});
