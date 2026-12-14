import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius } from "@/constants/theme";
import { addToBag } from "@/lib/bag";
import { parsePrice } from "@/lib/drafts";
import { formatPrice, photoUrl } from "@/lib/listings";
import { answerOffer, getOffer, type Offer, offerPrice, offerStage, offerStatusLabel } from "@/lib/offers";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; offer: Offer | null };

/** M1: one offer, where the seller accepts, counters or declines, and the buyer answers a counter or buys. */
export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const [loaded, setLoaded] = useState<{ id: string; state: LoadState } | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((now) => now + 1), []);

  useEffect(() => {
    let current = true;
    getOffer(id).then((result) => {
      if (current) {
        setLoaded({ id, state: result.ok ? { status: "loaded", offer: result.value } : { status: "error", message: result.message } });
      }
    });
    return () => {
      current = false;
    };
  }, [id, version]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Offer
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.offer ? <Text style={styles.text}>We couldn&apos;t find that offer.</Text> : null}
        {state.status === "loaded" && state.offer ? (
          <OfferCard offer={state.offer} isSeller={state.offer.seller_id === session?.user.id} onAnswered={reload} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function OfferCard({ offer, isSeller, onAnswered }: { offer: Offer; isSeller: boolean; onAnswered: () => void }) {
  const [busy, setBusy] = useState<"accept" | "decline" | "counter" | "buy" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [countering, setCountering] = useState(false);
  const [counterText, setCounterText] = useState("");
  const now = new Date();
  const stage = offerStage(offer, now);
  const myTurn = (isSeller && stage === "waiting_for_seller") || (!isSeller && stage === "waiting_for_buyer");

  async function answer(action: "accept" | "decline" | "counter") {
    const counterPence = action === "counter" ? parsePrice(counterText) : undefined;
    if (counterPence === null) {
      setError("Enter a counter in pounds and pence.");
      return;
    }
    setBusy(action);
    setError(null);
    const result = await answerOffer(offer.id, action, counterPence);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCountering(false);
    onAnswered();
  }

  async function buy() {
    setBusy("buy");
    setError(null);
    const result = await addToBag(offer.listing_id);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push("/bag");
  }

  const who = offer.counter_pence
    ? isSeller
      ? `Your counter to their ${formatPrice(offer.amount_pence)}`
      : `The seller's counter to your ${formatPrice(offer.amount_pence)}`
    : isSeller
      ? "Offer from a buyer"
      : "Your offer";

  return (
    <>
      {offer.listing ? (
        <Pressable accessibilityRole="link" onPress={() => router.push(`/listing/${offer.listing_id}`)} style={styles.piece}>
          <View style={styles.thumb}>
            {offer.listing.front_photo_path ? (
              <Image source={photoUrl(offer.listing.front_photo_path)} style={styles.photo} contentFit="cover" />
            ) : null}
          </View>
          <View style={styles.grow}>
            <Text style={styles.text}>{offer.listing.title}</Text>
            {offer.listing.price_pence ? <Text style={styles.muted}>Listed at {formatPrice(offer.listing.price_pence)}</Text> : null}
          </View>
        </Pressable>
      ) : null}
      <View style={styles.card}>
        <Text style={styles.muted}>{who}</Text>
        <Text style={styles.amount}>{formatPrice(offerPrice(offer))}</Text>
        <Text style={[styles.status, (myTurn || stage === "accepted") && styles.statusActive]}>{offerStatusLabel(offer, isSeller, now)}</Text>
        <FormError message={error} />
        {myTurn ? (
          <View style={styles.actions}>
            <Button label="Accept" onPress={() => answer("accept")} busy={busy === "accept"} disabled={busy !== null} />
            {isSeller && !countering ? <Button label="Counter" variant="secondary" onPress={() => setCountering(true)} disabled={busy !== null} /> : null}
            {countering ? (
              <>
                <TextField label="Your counter, £" value={counterText} onChangeText={setCounterText} keyboardType="decimal-pad" />
                <Button label="Send counter" variant="secondary" onPress={() => answer("counter")} busy={busy === "counter"} disabled={busy !== null} />
              </>
            ) : null}
            <Button label="Decline" variant="secondary" onPress={() => answer("decline")} busy={busy === "decline"} disabled={busy !== null} />
          </View>
        ) : null}
        {!isSeller && stage === "accepted" ? (
          <Button label={`Buy now for ${formatPrice(offerPrice(offer))}`} onPress={buy} busy={busy === "buy"} />
        ) : null}
        {!isSeller && (stage === "declined" || stage === "expired" || stage === "hold_ended") && offer.listing ? (
          <Text style={styles.muted}>You can still buy it at the listed price, or make a new offer.</Text>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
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
  piece: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  thumb: {
    width: 40,
    height: 52,
    borderRadius: radius.small,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  grow: {
    flex: 1,
  },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    alignItems: "stretch",
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  amount: {
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ink,
  },
  status: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.selected,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  statusActive: {
    backgroundColor: colors.highlight,
  },
  actions: {
    gap: 8,
  },
});
