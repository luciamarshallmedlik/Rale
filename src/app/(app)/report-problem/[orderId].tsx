import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { DisputePhotoPicker } from "@/components/dispute-photo-picker";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { DISPUTE_REASONS, type DisputeReason, openDispute } from "@/lib/disputes";
import { useSession } from "@/lib/session";

/** R2: the buyer reports a problem with a delivered order, within 2 days of delivery. */
export default function ReportProblem() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const userId = useSession().session?.user.id;
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) {
      return setError("Choose what went wrong.");
    }
    if (description.trim().length < 10) {
      return setError("Describe the problem in at least 10 characters.");
    }
    if (reason !== "didnt_arrive" && photos.length === 0) {
      return setError("Add at least one photo of the problem.");
    }
    setBusy(true);
    setError(null);
    const result = await openDispute(orderId, reason, description, photos);
    setBusy(false);
    if (result.ok) {
      router.replace(`/dispute/${orderId}`);
    } else {
      setError(result.message);
    }
  }

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Report a problem
        </Text>
        <Text style={styles.text}>
          Tell us what&apos;s wrong within 2 days of delivery. The seller&apos;s payment is held while it&apos;s sorted, and they have 2 days to
          answer.
        </Text>
        <Text style={styles.label}>What went wrong?</Text>
        <View style={styles.chips}>
          {DISPUTE_REASONS.map((option) => (
            <Chip key={option.value} label={option.label} selected={reason === option.value} onPress={() => setReason(option.value)} />
          ))}
        </View>
        <TextField label="Describe the problem" value={description} onChangeText={setDescription} multiline maxLength={2000} />
        {userId ? <DisputePhotoPicker userId={userId} orderId={orderId} paths={photos} onChange={setPhotos} /> : null}
        {reason && reason !== "didnt_arrive" ? <Text style={styles.muted}>Add at least one photo showing the problem.</Text> : null}
        <FormError message={error} />
        <Button label="Send to the seller" onPress={send} busy={busy} />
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
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});
