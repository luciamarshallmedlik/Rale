import { router } from "expo-router";
import { useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import { requestCapturePermissions } from "@/lib/capture-permissions";

const OPEN_ON_PHONE_LINK = "rale://capture?for=wardrobe";

/**
 * W2: a blue button that opens the guided camera to film my wardrobe.
 * On the web, where there's no camera capture, it shows a code to open the phone app instead.
 */
export function FilmWardrobe({ label = "Film your wardrobe" }: { label?: string }) {
  const [refused, setRefused] = useState(false);
  const [showingCode, setShowingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (Platform.OS === "web") {
    return (
      <View style={styles.box}>
        <FilmButton label={label} onPress={() => setShowingCode(!showingCode)} />
        {showingCode ? (
          <View style={styles.code}>
            <QRCode value={OPEN_ON_PHONE_LINK} size={88} color={colors.ink} backgroundColor={colors.surface} />
            <Text style={[styles.text, styles.codeText]}>Scan this with your phone to film your pieces in the app.</Text>
          </View>
        ) : null}
      </View>
    );
  }

  async function start() {
    setError(null);
    try {
      const allowed = await requestCapturePermissions();
      setRefused(!allowed);
      if (allowed) {
        router.push("/capture?for=wardrobe");
      }
    } catch (cause) {
      console.error("Asking for camera and microphone permission failed", cause);
      setError("We couldn't open the camera. Try again.");
    }
  }

  return (
    <View style={styles.box}>
      <FilmButton label={label} onPress={start} />
      {refused ? (
        <>
          <Text style={styles.text}>
            RALE needs your camera, microphone and speech recognition to film your pieces. You can turn them on in your phone&apos;s settings.
          </Text>
          <Button label="Open settings" variant="secondary" onPress={() => Linking.openSettings()} />
        </>
      ) : null}
      <FormError message={error} />
    </View>
  );
}

function FilmButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Icon name="video" size={18} color={colors.surface} />
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
  button: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.cobalt,
  },
  buttonLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.surface },
  code: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 16,
    maxWidth: 440,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  codeText: { flexShrink: 1 },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
});
