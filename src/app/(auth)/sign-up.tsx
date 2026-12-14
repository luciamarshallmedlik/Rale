import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { PASSWORD_HINT } from "@/lib/password-reset";
import { supabase } from "@/lib/supabase";

export default function SignUp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  async function createAccount() {
    setBusy(true);
    setError(null);
    setEmailTaken(false);
    const { data, error: signUpError } = await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);

    if (signUpError) {
      if (signUpError.code === "user_already_exists") {
        setEmailTaken(true);
        return;
      }
      console.error("Sign up failed", signUpError);
      setError(signUpError.message);
      return;
    }
    if (!data.session) {
      setCheckEmail(true);
    }
  }

  if (checkEmail) {
    return (
      <FormScreen title="Check your email">
        <Text style={styles.text}>
          We&apos;ve sent a link to {email.trim()}. Open it to confirm your account, then log in.
        </Text>
      </FormScreen>
    );
  }

  return (
    <FormScreen showBack title="Create your account">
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
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Text style={styles.hint}>{PASSWORD_HINT}</Text>
      <FormError message={error} />
      {emailTaken ? (
        <Text accessibilityRole="alert" style={styles.text}>
          There&apos;s already an account with this email.{" "}
          <Link href="/log-in" style={styles.link}>
            Log in instead
          </Link>
        </Text>
      ) : null}
      <Button label="Create account" onPress={createAccount} busy={busy} disabled={!email || !password} />
      <Text style={styles.text}>
        Already have an account?{" "}
        <Link href="/log-in" style={styles.link}>
          Log in
        </Link>
      </Text>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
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
