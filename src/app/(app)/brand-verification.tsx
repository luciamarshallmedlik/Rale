import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { type BrandVerificationRequest, getMyBrandVerification, requestBrandVerification } from "@/lib/brand-verification";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "failed"; message: string } | { status: "loaded"; request: BrandVerificationRequest | null };

/** T4: Settings → Brand verification. A brand gives its company details; a Moderator checks them. */
export default function BrandVerificationScreen() {
  const { profile } = useSession();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getMyBrandVerification().then((result) => {
      if (current) {
        setState(result.ok ? { status: "loaded", request: result.value } : { status: "failed", message: result.message });
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  const request = state.status === "loaded" ? state.request : null;
  const verified = profile?.is_verified_brand || request?.status === "approved";

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Brand verification
        </Text>
        {state.status === "failed" ? <FormError message={state.message} /> : null}
        {verified ? (
          <Text style={styles.text}>
            Your account is a verified brand. Your listings show the Brand badge, appear under the Brands filter, and can be tagged
            Archive, Sample or Unworn return.
          </Text>
        ) : null}
        {!verified && request?.status === "pending" ? (
          <Text style={styles.text}>We&apos;re checking the details for {request.company_name}. We&apos;ll tell you when we&apos;ve decided.</Text>
        ) : null}
        {!verified && request?.status === "rejected" ? (
          <Text style={styles.text}>
            Your last request wasn&apos;t approved.{request.decision_reason ? ` Reason: ${request.decision_reason}` : ""} You can ask again below.
          </Text>
        ) : null}
        {state.status === "loaded" && !verified && request?.status !== "pending" ? (
          <RequestForm onSent={() => setVersion((previous) => previous + 1)} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function RequestForm({ onSent }: { onSent: () => void }) {
  const [companyName, setCompanyName] = useState("");
  const [companyNumber, setCompanyNumber] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const result = await requestBrandVerification(companyName, companyNumber, email);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    onSent();
  }

  return (
    <>
      <Text style={styles.text}>
        Verified brands get the Brand badge, appear under the Brands filter, and can tag listings Archive, Sample or Unworn return.
        We check your details with Companies House.
      </Text>
      <TextField label="Company name" value={companyName} onChangeText={setCompanyName} />
      <TextField label="Companies House number" value={companyNumber} onChangeText={setCompanyNumber} autoCapitalize="characters" />
      <TextField
        label="Contact email on your brand's website domain"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <FormError message={error} />
      <Button label="Ask to be verified" onPress={send} busy={busy} disabled={!companyName.trim() || !companyNumber.trim() || !email.trim()} />
    </>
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
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
