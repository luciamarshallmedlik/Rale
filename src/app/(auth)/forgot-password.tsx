import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { sendResetLink } from "@/lib/password-reset";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function sendLink() {
    setBusy(true);
    setError(null);
    const result = await sendResetLink(email);
    setBusy(false);
    if (result.ok) {
      setSentTo(email.trim());
    } else {
      setError(result.message);
    }
  }

  if (sentTo) {
    return (
      <FormScreen showBack title="Check your email">
        <Text style={styles.text}>
          If there&apos;s an account for {sentTo}, we&apos;ve sent it a link to choose a new password. Open it on
          this phone or browser within 30 minutes. It can take a minute to arrive.
        </Text>
      </FormScreen>
    );
  }

  return (
    <FormScreen showBack title="Reset your password">
      <Text style={styles.text}>Enter the email you signed up with and we&apos;ll send you a link.</Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <FormError message={error} />
      <Button label="Send link" onPress={sendLink} busy={busy} disabled={!email.trim()} />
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
});
