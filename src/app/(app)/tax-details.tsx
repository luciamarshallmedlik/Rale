import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius } from "@/constants/theme";
import { submitTaxDetails, type TaxIdKind } from "@/lib/tax";

const KINDS: { kind: TaxIdKind; label: string; field: string; placeholder: string }[] = [
  { kind: "nino", label: "National Insurance number", field: "National Insurance number", placeholder: "2 letters, 6 numbers, a letter" },
  { kind: "utr", label: "Unique Taxpayer Reference (UTR)", field: "UTR", placeholder: "10 numbers" },
];

/** T6: a seller over HMRC's reporting threshold gives the details RALE reports. Date of birth is from sign up. */
export default function TaxDetailsScreen() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [kind, setKind] = useState<TaxIdKind>("nino");
  const [taxId, setTaxId] = useState("");
  const [address, setAddress] = useState("");
  const [town, setTown] = useState("");
  const [postcode, setPostcode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = KINDS.find((choice) => choice.kind === kind) ?? KINDS[0];

  async function save() {
    setBusy(true);
    setError(null);
    const result = await submitTaxDetails({ firstName, lastName, kind, taxId, address, town, postcode });
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    router.replace("/sell");
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Your tax details
        </Text>
        <Text style={styles.text}>
          By law, RALE reports sellers with 30 or more sales, or about £1,700 or more in sales, in a year to HMRC. We send your name,
          date of birth, address, tax number and what you sold. It doesn&apos;t always mean you owe tax: HMRC&apos;s website explains
          when you do.
        </Text>
        <TextField label="Legal first name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" />
        <TextField label="Legal last name" value={lastName} onChangeText={setLastName} autoComplete="family-name" />
        <Text style={styles.muted}>As on your passport or other official documents.</Text>
        {KINDS.map((choice) => (
          <Pressable
            key={choice.kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: kind === choice.kind }}
            onPress={() => setKind(choice.kind)}
            style={[styles.choice, kind === choice.kind && styles.chosen]}
          >
            <Text style={styles.choiceText}>{choice.label}</Text>
          </Pressable>
        ))}
        <TextField label={chosen.field} placeholder={chosen.placeholder} value={taxId} onChangeText={setTaxId} autoCapitalize="characters" />
        <TextField label="Home address" value={address} onChangeText={setAddress} autoComplete="street-address" />
        <TextField label="Town" value={town} onChangeText={setTown} />
        <TextField label="Postcode" value={postcode} onChangeText={setPostcode} autoCapitalize="characters" autoComplete="postal-code" />
        <Text style={styles.muted}>Only RALE sees these. They&apos;re never shown on your profile.</Text>
        <FormError message={error} />
        <Button label="Save tax details" onPress={save} busy={busy} />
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
    gap: 14,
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
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  choice: {
    padding: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  chosen: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  choiceText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
});
