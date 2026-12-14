import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FormScreen } from "@/components/form-screen";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { toIsoDate } from "@/lib/date-of-birth";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

// Errors raised by complete_sign_up() carry messages written for users.
const USER_FACING_ERROR_CODES = new Set(["22023", "23505", "28000"]);

export default function FinishProfile() {
  const { refreshProfile } = useSession();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [underAge, setUnderAge] = useState(false);

  async function finish() {
    setError(null);
    const dateOfBirth = toIsoDate(day, month, year);
    if (!dateOfBirth) {
      setError("Enter a valid date of birth.");
      return;
    }
    if (!acceptedTerms) {
      setError("You need to accept the Terms and Privacy policy.");
      return;
    }

    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("complete_sign_up", {
      p_username: username,
      p_display_name: displayName,
      p_date_of_birth: dateOfBirth,
      p_accepted_terms: acceptedTerms,
    });
    setBusy(false);

    if (rpcError) {
      if (rpcError.code === "23505" && rpcError.message.startsWith("duplicate key")) {
        setError("That username is taken.");
        return;
      }
      if (USER_FACING_ERROR_CODES.has(rpcError.code)) {
        setError(rpcError.message);
        return;
      }
      console.error("Finishing sign-up failed", rpcError);
      setError("Something went wrong. Try again.");
      return;
    }
    if (data === "under_18") {
      setUnderAge(true);
      return;
    }
    await refreshProfile();
  }

  async function leave() {
    // The account no longer exists on the server, so only the local session is cleared.
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      console.error("Clearing session failed", signOutError);
    }
  }

  if (underAge) {
    return (
      <FormScreen title="Sorry">
        <Text style={styles.text}>
          RALE is for people aged 18 and over, so we can&apos;t create your account. We haven&apos;t kept your
          details.
        </Text>
        <Button label="OK" onPress={leave} />
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Finish your profile">
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoComplete="username-new"
        autoCorrect={false}
      />
      <TextField label="Display name" value={displayName} onChangeText={setDisplayName} autoComplete="name" />
      <View style={styles.dateRow}>
        <View style={styles.dateDay}>
          <TextField label="Day" value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} placeholder="DD" />
        </View>
        <View style={styles.dateDay}>
          <TextField label="Month" value={month} onChangeText={setMonth} keyboardType="number-pad" maxLength={2} placeholder="MM" />
        </View>
        <View style={styles.dateYear}>
          <TextField label="Year" value={year} onChangeText={setYear} keyboardType="number-pad" maxLength={4} placeholder="YYYY" />
        </View>
      </View>
      <Text style={styles.hint}>Date of birth. RALE is for people aged 18 and over. This isn&apos;t shown on your profile.</Text>
      <View style={styles.terms}>
        <Switch
          accessibilityLabel="I agree to the Terms and Privacy policy"
          value={acceptedTerms}
          onValueChange={setAcceptedTerms}
        />
        <Text style={styles.text}>
          I agree to the{" "}
          <Text accessibilityRole="link" onPress={() => router.push("/terms")} style={styles.link}>
            Terms
          </Text>{" "}
          and{" "}
          <Text accessibilityRole="link" onPress={() => router.push("/privacy")} style={styles.link}>
            Privacy policy
          </Text>
        </Text>
      </View>
      <FormError message={error} />
      <Button label="Continue" onPress={finish} busy={busy} disabled={!username || !displayName} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  text: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  link: {
    textDecorationLine: "underline",
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  dateRow: {
    flexDirection: "row",
    gap: 12,
  },
  dateDay: {
    flex: 1,
  },
  dateYear: {
    flex: 2,
  },
  terms: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
