import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { DisputePhotoPicker } from "@/components/dispute-photo-picker";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { ReturnBooking } from "@/components/return-booking";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius } from "@/constants/theme";
import { actOnDispute, bookReturnBy, type Dispute, type DisputeAction, disputePhotoUrls, disputeStage, getDispute, reasonLabel } from "@/lib/disputes";
import { formatPrice } from "@/lib/listings";
import { formatDeadline } from "@/lib/notifications";
import { parsePrice } from "@/lib/drafts";
import { useSession } from "@/lib/session";

type Loaded = { dispute: Dispute; buyerPhotos: string[]; sellerPhotos: string[] };
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; value: Loaded | null };

async function loadDispute(orderId: string): Promise<LoadState> {
  const result = await getDispute(orderId);
  if (!result.ok) {
    return { status: "error", message: result.message };
  }
  if (!result.value) {
    return { status: "loaded", value: null };
  }
  const [buyerPhotos, sellerPhotos] = await Promise.all([disputePhotoUrls(result.value.photo_paths), disputePhotoUrls(result.value.seller_photo_paths)]);
  return { status: "loaded", value: { dispute: result.value, buyerPhotos, sellerPhotos } };
}

/** R2 and R3: one dispute, as the buyer or the seller sees it, with what they can do next. */
export default function DisputeScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const userId = useSession().session?.user.id;
  const [loaded, setLoaded] = useState<{ orderId: string; state: LoadState } | null>(null);

  const reload = useCallback(() => {
    let current = true;
    loadDispute(orderId).then((state) => {
      if (current) {
        setLoaded({ orderId, state });
      }
    });
    return () => {
      current = false;
    };
  }, [orderId]);

  useEffect(reload, [reload]);

  const state: LoadState = loaded?.orderId === orderId ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Problem with order
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.value ? <Text style={styles.text}>We couldn&apos;t find a problem reported for this order.</Text> : null}
        {state.status === "loaded" && state.value && userId ? <DisputeDetails loaded={state.value} userId={userId} onChanged={reload} /> : null}
      </View>
    </ScrollView>
  );
}

function DisputeDetails({ loaded, userId, onChanged }: { loaded: Loaded; userId: string; onChanged: () => void }) {
  const { dispute, buyerPhotos, sellerPhotos } = loaded;
  const isSeller = dispute.seller_id === userId;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(step: DisputeAction) {
    setBusy(step.action);
    setError(null);
    const result = await actOnDispute(dispute.order_id, step);
    setBusy(null);
    if (result.ok) {
      onChanged();
    } else {
      setError(result.message);
    }
  }

  const open = dispute.status === "awaiting_seller" || dispute.status === "partial_offered" || dispute.status === "seller_replied";
  return (
    <>
      <View style={styles.status}>
        <Text style={styles.text}>{disputeStage(dispute, isSeller)}</Text>
        {dispute.decision_reason ? <Text style={styles.muted}>RALE&apos;s reason: {dispute.decision_reason}</Text> : null}
        {dispute.status === "awaiting_seller" ? <Text style={styles.muted}>Seller answers by {formatDeadline(dispute.respond_by)}.</Text> : null}
        {dispute.status === "return_due" && dispute.return_due_at && !dispute.return_shipment ? (
          <Text style={styles.muted}>
            {isSeller ? "The buyer has until" : "Book the courier by"} {formatDeadline(bookReturnBy(dispute.return_due_at))}
            {isSeller ? " to book the courier." : ", or the dispute closes."}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{isSeller ? "The buyer says" : "You said"}</Text>
        <Text style={styles.strong}>{reasonLabel(dispute.reason)}</Text>
        <Text style={styles.text}>{dispute.description}</Text>
        <Photos urls={buyerPhotos} />
      </View>

      {dispute.partial_refund_pence ? (
        <View style={styles.card}>
          <Text style={styles.label}>Partial refund offered</Text>
          <Text style={styles.strong}>{formatPrice(dispute.partial_refund_pence)}</Text>
        </View>
      ) : null}
      {dispute.seller_reply ? (
        <View style={styles.card}>
          <Text style={styles.label}>{isSeller ? "You replied" : "The seller says"}</Text>
          <Text style={styles.text}>{dispute.seller_reply}</Text>
          <Photos urls={sellerPhotos} />
        </View>
      ) : null}

      <FormError message={error} />
      {isSeller && dispute.status === "awaiting_seller" ? <SellerAnswer dispute={dispute} userId={userId} busy={busy} act={act} /> : null}
      {!isSeller && dispute.status === "partial_offered" && dispute.partial_refund_pence ? (
        <Button
          label={`Accept ${formatPrice(dispute.partial_refund_pence)} refund`}
          onPress={() => act({ action: "accept_partial" })}
          busy={busy === "accept_partial"}
        />
      ) : null}
      {dispute.status === "partial_offered" || dispute.status === "seller_replied" ? (
        <Button label="Ask RALE to decide" variant="secondary" onPress={() => act({ action: "escalate" })} busy={busy === "escalate"} />
      ) : null}
      {!isSeller && open ? (
        <Button label="Close, the problem is sorted" variant="secondary" onPress={() => act({ action: "withdraw" })} busy={busy === "withdraw"} />
      ) : null}
      {dispute.status === "return_due" || dispute.status === "refunded" ? (
        <ReturnBooking orderId={dispute.order_id} shipment={dispute.return_shipment} isSeller={isSeller} userId={userId} onChanged={onChanged} />
      ) : null}
    </>
  );
}

type SellerAnswerProps = { dispute: Dispute; userId: string; busy: string | null; act: (step: DisputeAction) => void };

function SellerAnswer({ dispute, userId, busy, act }: SellerAnswerProps) {
  const [mode, setMode] = useState<"partial" | "reply" | null>(null);
  const [amount, setAmount] = useState("");
  const [reply, setReply] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  function sendPartial() {
    const pence = parsePrice(amount);
    if (pence === null || pence < 100) {
      return setError("Enter a refund of at least £1.");
    }
    setError(null);
    act({ action: "partial_refund", amount_pence: pence });
  }

  function sendReply() {
    if (reply.trim().length === 0) {
      return setError("Write your reply.");
    }
    setError(null);
    act({ action: "reply", reply, photo_paths: photos });
  }

  return (
    <View style={styles.actions}>
      <Button label="Accept a return" onPress={() => act({ action: "accept_return" })} busy={busy === "accept_return"} />
      <Button label="Offer a partial refund" variant="secondary" onPress={() => setMode("partial")} />
      <Button label="Reply with my side" variant="secondary" onPress={() => setMode("reply")} />
      {mode === "partial" ? (
        <View style={styles.card}>
          <TextField label="Partial refund, £" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <Text style={styles.muted}>Less than the price. It comes off your payout, and the buyer keeps the piece.</Text>
          <Button label="Send offer" onPress={sendPartial} busy={busy === "partial_refund"} />
        </View>
      ) : null}
      {mode === "reply" ? (
        <View style={styles.card}>
          <TextField label="Your side" value={reply} onChangeText={setReply} multiline maxLength={2000} />
          <DisputePhotoPicker userId={userId} orderId={dispute.order_id} paths={photos} onChange={setPhotos} />
          <Button label="Send reply" onPress={sendReply} busy={busy === "reply"} />
        </View>
      ) : null}
      <FormError message={error} />
    </View>
  );
}

function Photos({ urls }: { urls: string[] }) {
  if (urls.length === 0) {
    return null;
  }
  return (
    <View style={styles.photos}>
      {urls.map((url) => (
        <Image key={url} source={url} style={styles.photo} contentFit="cover" accessibilityLabel="Photo of the problem" />
      ))}
    </View>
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
  status: {
    gap: 4,
  },
  card: {
    gap: 8,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  actions: {
    gap: 10,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  strong: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  photos: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  photo: {
    width: 96,
    height: 120,
    borderRadius: radius.small,
    backgroundColor: colors.placeholder,
  },
});
