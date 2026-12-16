import { Redirect, useLocalSearchParams } from "expo-router";
import { lazy, Suspense } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { SPEECH_AVAILABLE } from "@/lib/speech-available";

// Loaded only when the phone has speech recognition: in Expo Go, loading them would crash the app.
const CaptureSession = lazy(() => import("@/components/capture-session").then((module) => ({ default: module.CaptureSession })));
const SnapsSession = lazy(() => import("@/components/snaps-session").then((module) => ({ default: module.SnapsSession })));

/**
 * S2 and W2: the guided camera, for listings or, opened with ?for=wardrobe, for my own wardrobe.
 * Opened with ?mode=snaps, sellers photograph every piece first and say the details afterwards.
 */
export default function Capture() {
  const params = useLocalSearchParams<{ for?: string; mode?: string }>();
  const forWardrobe = params.for === "wardrobe";
  if (Platform.OS === "web") {
    return <Redirect href={forWardrobe ? "/wardrobe?tab=Pieces" : "/sell"} />;
  }
  if (!SPEECH_AVAILABLE) {
    return (
      <View style={styles.message}>
        <Text style={styles.text}>Filming with your voice needs the RALE app. It isn&apos;t available in Expo Go.</Text>
      </View>
    );
  }
  return (
    <Suspense fallback={<ActivityIndicator color={colors.ink} style={styles.message} />}>
      {params.mode === "snaps" && !forWardrobe ? <SnapsSession /> : <CaptureSession forWardrobe={forWardrobe} />}
    </Suspense>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1, justifyContent: "center", padding: 32, backgroundColor: colors.background },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlign: "center", color: colors.ink },
});
