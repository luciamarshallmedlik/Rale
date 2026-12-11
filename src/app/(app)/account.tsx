import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { changeEmail } from "@/lib/account";
import { PASSWORD_HINT, passwordProblem, setNewPassword } from "@/lib/password-reset";
import { useSession } from "@/lib/session";

/** A4: Settings → Name, email and password. */
export default function AccountScreen() {
  const { session, profile } = useSession();
  const [email, setEmail] = useState("");
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [passwordNote, setPasswordNote] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"email" | "password" | null>(null);

  async function saveEmail() {
    setBusy("email");
    setEmailError(null);
    setEmailNote(null);
    const result = await changeEmail(email);
    setBusy(null);
    if (!result.ok) {
      return setEmailError(result.message);
    }
    setEmail("");
    setEmailNote(`We've emailed a link to ${email.trim()}. Your email changes once you open it.`);
  }

  async function savePassword() {
    const problem = passwordProblem(password, repeated);
    if (problem) {
      return setPasswordError(problem);
    }
    setBusy("password");
    setPasswordError(null);
    setPasswordNote(null);
    const result = await setNewPassword(password);
    setBusy(null);
    if (!result.ok) {
      return setPasswordError(result.message);
    }
    setPassword("");
    setRepeated("");
    setPasswordNote("Your password is changed.");
  }

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Name, email and password
        </Text>

        <Text style={styles.heading}>Name</Text>
        <Text style={styles.text}>{profile?.display_name}</Text>
        <Button label="Edit profile" variant="secondary" onPress={() => router.push("/edit-profile")} />

        <Text style={styles.heading}>Email</Text>
        <Text style={styles.text}>{session?.user.email}</Text>
        <TextField
          label="New email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <FormError message={emailError} />
        {emailNote ? <Text style={styles.note}>{emailNote}</Text> : null}
        <Button label="Change email" onPress={saveEmail} busy={busy === "email"} disabled={!email.trim()} />

        <Text style={styles.heading}>Password</Text>
        <TextField
          label="New password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <Text style={styles.note}>{PASSWORD_HINT}</Text>
        <TextField
          label="Type it again"
          value={repeated}
          onChangeText={setRepeated}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <FormError message={passwordError} />
        {passwordNote ? <Text style={styles.note}>{passwordNote}</Text> : null}
        <Button label="Change password" onPress={savePassword} busy={busy === "password"} disabled={!password || !repeated} />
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
    gap: 12,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  heading: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
