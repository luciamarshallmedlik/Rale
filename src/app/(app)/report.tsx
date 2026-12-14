import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { REPORT_REASONS_BY_KIND, reportContent, type ReportKind } from "@/lib/reports";

const REPORT_TITLES: Record<ReportKind, string> = {
  listing: "Report this listing",
  post: "Report this post",
  comment: "Report this comment",
  profile: "Report this account",
};

/** T1: report a listing, post, comment or profile, with a reason and optional detail. Opened as /report?kind=listing&id=… */
export default function ReportScreen() {
  const params = useLocalSearchParams<{ kind: string; id: string; name?: string }>();
  const kind: ReportKind = params.kind === "profile" || params.kind === "post" || params.kind === "comment" ? params.kind : "listing";
  const reasons = REPORT_REASONS_BY_KIND[kind];
  const [reason, setReason] = useState<(typeof reasons)[number]["value"] | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!reason) {
      return setError("Choose a reason.");
    }
    setBusy(true);
    setError(null);
    const result = await reportContent(kind, params.id, reason, detail);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setSent(true);
  }

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          {REPORT_TITLES[kind]}
        </Text>
        {params.name ? <Text style={styles.muted}>{params.name}</Text> : null}
        {sent ? (
          <Text style={styles.text}>Thanks for telling us. The RALE team will look at it, and we&apos;ll let you know when it&apos;s decided.</Text>
        ) : (
          <>
            <View style={styles.choices}>
              {reasons.map((option) => (
                <Chip key={option.value} label={option.label} selected={reason === option.value} onPress={() => setReason(option.value)} />
              ))}
            </View>
            <TextInput
              accessibilityLabel="Anything else we should know (optional)"
              placeholder="Anything else we should know (optional)"
              placeholderTextColor={colors.muted}
              value={detail}
              onChangeText={setDetail}
              maxLength={500}
              multiline
              style={styles.input}
            />
            <FormError message={error} />
            <Button label="Send report" onPress={send} busy={busy} />
          </>
        )}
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
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  input: {
    minHeight: 100,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: "top",
  },
});
