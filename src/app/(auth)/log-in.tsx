import { Link, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { supabase } from "@/lib/supabase";

export default function LogIn() {
  const { passwordChanged } = useLocalSearchParams<{ passwordChanged?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logIn() {
    setBusy(true);
    setError(null);
    const { error: logInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);

    if (logInError) {
      if (logInError.code === "invalid_credentials") {
        setError("Email or password is incorrect.");
        return;
      }
      console.error("Log in failed", logInError);
      setError(logInError.message);
    }
  }

  return (
    <FormScreen showBack title="Welcome back">
      {passwordChanged ? (
        <Text accessibilityRole="alert" style={styles.text}>
          Your password is changed. Log in with your new password.
        </Text>
      ) : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
      />
      <Link href="/forgot-password" style={[styles.text, styles.link]}>
        Forgot password?
      </Link>
      <FormError message={error} />
      <Button label="Log in" onPress={logIn} busy={busy} disabled={!email || !password} />
      <Text style={styles.text}>
        New here?{" "}
        <Link href="/sign-up" style={styles.link}>
          Create account
        </Link>
      </Text>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  link: {
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
