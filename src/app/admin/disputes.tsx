import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { colors } from "@/constants/theme";
import { decideDispute, type DisputeDecision, type EscalatedDispute, getDisputePhotoLinks, getEscalatedDisputes } from "@/lib/admin";
import { parsePrice } from "@/lib/drafts";
import { reasonLabel } from "@/lib/disputes";
import { formatPrice } from "@/lib/listings";

const WORKING_DAYS_TO_DECIDE = 3;

/** R4, Admins only: escalated disputes, decided within 3 working days. */
export default function DisputesScreen() {
  const [disputes, setDisputes] = useState<EscalatedDispute[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getEscalatedDisputes().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setDisputes(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  return (
    <AdminPage title="Disputes">
      <Text style={adminStyles.muted}>Decide each within {WORKING_DAYS_TO_DECIDE} working days of it being passed to RALE.</Text>
      <FormError message={error} />
      {disputes?.length === 0 ? <Text style={adminStyles.muted}>No disputes are waiting for a decision.</Text> : null}
      {disputes?.map((dispute) => (
        <DisputeCard key={dispute.order_id} dispute={dispute} onDecided={() => setVersion((previous) => previous + 1)} />
      ))}
    </AdminPage>
  );
}

const DECISIONS: { value: DisputeDecision; label: string }[] = [
  { value: "full_refund", label: "Full refund" },
  { value: "partial_refund", label: "Partial refund" },
  { value: "return_required", label: "Return required" },
  { value: "rejected", label: "Claim rejected" },
];

function DisputeCard({ dispute, onDecided }: { dispute: EscalatedDispute; onDecided: () => void }) {
  const [decision, setDecision] = useState<DisputeDecision | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [photos, setPhotos] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function showPhotos() {
    const result = await getDisputePhotoLinks(dispute.order_id);
    if (!result.ok) {
      return setError(result.message);
    }
    setPhotos(result.value);
  }

  async function decide() {
    if (!decision) {
      return setError("Choose a decision.");
    }
    if (!reason.trim()) {
      return setError("Write the reason. Both the buyer and the seller see it.");
    }
    const amountPence = decision === "partial_refund" ? parsePrice(amount) : undefined;
    if (decision === "partial_refund" && amountPence === null) {
      return setError("Enter the partial refund in pounds, like 12.50.");
    }
    setBusy(true);
    setError(null);
    const result = await decideDispute(dispute.order_id, decision, reason, amountPence ?? undefined);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    onDecided();
  }

  const fullRefund = dispute.items_pence + dispute.postage_pence;
  const photoPaths = [...dispute.photo_paths, ...dispute.seller_photo_paths];

  return (
    <View accessibilityLabel={`Dispute on order ${dispute.order_number}`} style={adminStyles.card}>
      <Text style={adminStyles.heading}>
        Order {dispute.order_number}: {dispute.titles?.join(", ")}
      </Text>
      <Text style={adminStyles.muted}>
        Passed to RALE {new Date(dispute.escalated_at ?? "").toLocaleString("en-GB", { timeZone: "Europe/London" })}. Items{" "}
        {formatPrice(dispute.items_pence)}, postage {formatPrice(dispute.postage_pence)}.
      </Text>
      <Text style={adminStyles.cell}>
        Buyer @{dispute.buyer_username}: {reasonLabel(dispute.reason)}. {dispute.description}
      </Text>
      <Text style={adminStyles.cell}>
        Seller @{dispute.seller_username}: {dispute.seller_reply ?? "No reply."}
        {dispute.partial_refund_pence ? ` Offered ${formatPrice(dispute.partial_refund_pence)} back.` : ""}
      </Text>
      {photoPaths.length > 0 && !photos ? (
        <Pressable accessibilityRole="button" onPress={showPhotos}>
          <Text style={styles.link}>Show {photoPaths.length} photos</Text>
        </Pressable>
      ) : null}
      {photos ? (
        <View style={adminStyles.choices}>
          {photoPaths.map((path) =>
            photos[path] ? <Image key={path} source={photos[path]} accessibilityLabel="Dispute photo" style={styles.photo} contentFit="cover" /> : null,
          )}
        </View>
      ) : null}
      <View style={adminStyles.choices}>
        {DECISIONS.map((option) => (
          <Chip key={option.value} label={option.label} selected={decision === option.value} onPress={() => setDecision(option.value)} />
        ))}
      </View>
      {decision === "full_refund" ? (
        <Text style={adminStyles.muted}>
          The buyer gets {formatPrice(fullRefund)} back (price and postage, not the fee). The seller isn&apos;t paid and pays the postage.
        </Text>
      ) : null}
      {decision === "partial_refund" ? (
        <TextField label={`Refund, £ (up to ${formatPrice(dispute.items_pence)})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      ) : null}
      {decision === "return_required" ? (
        <Text style={adminStyles.muted}>The buyer books the courier within 10 days and gets the price and postage back once it&apos;s returned.</Text>
      ) : null}
      {decision === "rejected" ? <Text style={adminStyles.muted}>The seller&apos;s payout is released.</Text> : null}
      <TextField label="Reason both sides will see" value={reason} onChangeText={setReason} />
      <FormError message={error} />
      <Button label="Send decision" onPress={decide} busy={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  link: {
    color: colors.ink,
    textDecorationLine: "underline",
  },
  photo: {
    width: 140,
    height: 180,
    borderRadius: 8,
    backgroundColor: colors.placeholder,
  },
});
