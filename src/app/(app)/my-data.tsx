import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";
import { downloadMyData } from "@/lib/my-data";

/** A6: Settings → Download my data. */
export default function MyDataScreen() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function download() {
    setBusy(true);
    setError(null);
    const result = await downloadMyData();
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setDone(true);
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Download my data
        </Text>
        <Text style={styles.text}>
          Get a copy of everything RALE holds about you: your profile, listings, orders, offers, messages, payouts and settings. It
          comes as one file you can open in any text editor.
        </Text>
        <Text style={styles.muted}>The file holds private details, like your addresses and tax details. Keep it somewhere safe.</Text>
        <FormError message={error} />
        {done ? <Text style={styles.text}>Your file is ready.</Text> : null}
        <Button label="Download my data" onPress={download} busy={busy} />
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
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
