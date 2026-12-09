import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import {
  isResetLink,
  PASSWORD_HINT,
  passwordProblem,
  setNewPassword,
  signOutEverywhere,
  startResetFromLink,
} from "@/lib/password-reset";

type LinkState = { status: "ready" } | { status: "failed"; message: string } | null;

/** Takes the one-time code out of the address bar and browser history once it's been read. */
function forgetLinkInBrowser() {
  if (Platform.OS === "web") {
    window.history.replaceState(null, "", "/reset-password");
  }
}

/**
 * Opened by the link in the reset email. The link signs the person in just long enough to save a
 * new password, so this screen sits outside the signed-in and signed-out groups.
 */
export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const opened = useRef<string | null>(null);
  const [link, setLink] = useState<LinkState>(null);
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url || !isResetLink(url) || opened.current === url) {
      return;
    }
    opened.current = url;
    forgetLinkInBrowser();
    startResetFromLink(url).then((result) => {
      setLink(result.ok ? { status: "ready" } : { status: "failed", message: result.message });
    });
  }, [url]);

  async function save() {
    const problem = passwordSaved ? null : passwordProblem(password, repeated);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    if (!passwordSaved) {
      const saved = await setNewPassword(password);
      if (!saved.ok) {
        setBusy(false);
        setError(saved.message);
        return;
      }
      setPasswordSaved(true);
    }
    const signedOut = await signOutEverywhere();
    setBusy(false);
    if (signedOut.ok) {
      router.replace({ pathname: "/log-in", params: { passwordChanged: "yes" } });
    } else {
      setError(signedOut.message);
    }
  }

  if (link?.status === "ready") {
    return (
      <FormScreen title="Choose a new password">
        {passwordSaved ? null : (
          <>
            <TextField
              label="New password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <Text style={styles.hint}>{PASSWORD_HINT}</Text>
            <TextField
              label="Type it again"
              value={repeated}
              onChangeText={setRepeated}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
            />
          </>
        )}
        <FormError message={error} />
        <Button
          label={passwordSaved ? "Try again" : "Save new password"}
          onPress={save}
          busy={busy}
          disabled={!passwordSaved && (!password || !repeated)}
        />
        <Text style={styles.hint}>Saving signs you out on every phone and browser, including this one. Then log in with your new password.</Text>
      </FormScreen>
    );
  }

  if (link === null && isResetLink(url)) {
    return (
      <FormScreen title="Choose a new password">
        <ActivityIndicator color={colors.ink} />
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Reset your password">
      <Text accessibilityRole="alert" style={styles.text}>
        {link?.status === "failed" ? link.message : "Open the link in your reset email to choose a new password."}
      </Text>
      <Button label="Ask for a new link" variant="secondary" onPress={() => router.replace("/forgot-password")} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
