import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { ReturnBooking } from "@/components/return-booking";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, getPostagePrices } from "@/lib/listings";
import { changeOfMindRefund, getReturnDetails, requestChangeOfMindReturn, type ReturnDetails } from "@/lib/returns";
import { useSession } from "@/lib/session";

type Loaded = { details: ReturnDetails; returnPostage: number };
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; value: Loaded | null };

async function loadReturn(orderId: string): Promise<LoadState> {
  const [details, postage] = await Promise.all([getReturnDetails(orderId), getPostagePrices()]);
  if (!details.ok) {
    return { status: "error", message: details.message };
  }
  if (!postage.ok) {
    return { status: "error", message: postage.message };
  }
  return { status: "loaded", value: details.value ? { details: details.value, returnPostage: postage.value.standard ?? 0 } : null };
}

/** R1: a change of mind return from a business seller, as the buyer or the seller sees it. */
export default function ReturnScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const userId = useSession().session?.user.id;
  const [loaded, setLoaded] = useState<{ orderId: string; state: LoadState } | null>(null);

  const reload = useCallback(() => {
    let current = true;
    loadReturn(orderId).then((state) => {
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
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Return for a change of mind
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.value ? <Text style={styles.text}>We couldn&apos;t find that order.</Text> : null}
        {state.status === "loaded" && state.value && userId ? (
          state.value.details.change_of_mind_return ? (
            <ReturnStatus loaded={state.value} userId={userId} onChanged={reload} />
          ) : (
            <ChoosePieces loaded={state.value} onRequested={reload} />
          )
        ) : null}
      </View>
    </ScrollView>
  );
}

function ChoosePieces({ loaded, onRequested }: { loaded: Loaded; onRequested: () => void }) {
  const { details, returnPostage } = loaded;
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnable = details.order_items.filter((item) => !item.listing?.no_change_of_mind_return);
  const excluded = details.order_items.filter((item) => item.listing?.no_change_of_mind_return);
  const chosenPence = details.order_items.filter((item) => chosen.includes(item.listing_id)).reduce((sum, item) => sum + item.price_pence, 0);
  const everything = chosen.length === details.order_items.length;
  const refund = changeOfMindRefund(chosenPence, everything, details.postage_pence, returnPostage);

  function toggle(listingId: string) {
    setChosen((now) => (now.includes(listingId) ? now.filter((id) => id !== listingId) : [...now, listingId]));
  }

  async function request() {
    setBusy(true);
    setError(null);
    const result = await requestChangeOfMindReturn(details.id, chosen);
    setBusy(false);
    if (result.ok) {
      onRequested();
    } else {
      setError(result.message);
    }
  }

  return (
    <>
      <Text style={styles.text}>
        You bought from a business, so you can return pieces within 14 days of delivery without giving a reason. Choose what you&apos;re sending
        back.
      </Text>
      <View style={styles.chips}>
        {returnable.map((item) => (
          <Chip
            key={item.listing_id}
            label={`${item.title}, ${formatPrice(item.price_pence)}`}
            selected={chosen.includes(item.listing_id)}
            onPress={() => toggle(item.listing_id)}
          />
        ))}
      </View>
      {excluded.map((item) => (
        <Text key={item.listing_id} style={styles.muted}>
          {item.title} can&apos;t be returned for a change of mind, by law.
        </Text>
      ))}
      {chosen.length > 0 ? (
        <View style={styles.card}>
          <Row label="Pieces" pence={chosenPence} />
          {everything ? <Row label="Original postage" pence={details.postage_pence} /> : null}
          <Row label="Return postage" pence={-returnPostage} />
          <View style={styles.divider} />
          <Row label="Your refund" pence={refund} strong />
          {!everything ? <Text style={styles.muted}>Original postage is refunded only when everything goes back.</Text> : null}
        </View>
      ) : null}
      <FormError message={error} />
      <Button label="Ask to return" onPress={request} busy={busy} disabled={chosen.length === 0 || refund <= 0} />
      {chosen.length > 0 && refund <= 0 ? <Text style={styles.muted}>Returning only these would cost more than the refund.</Text> : null}
    </>
  );
}

function ReturnStatus({ loaded, userId, onChanged }: { loaded: Loaded; userId: string; onChanged: () => void }) {
  const { details } = loaded;
  const request = details.change_of_mind_return;
  if (!request) {
    return null;
  }
  const isSeller = details.seller_id === userId;
  const pieces = details.order_items.filter((item) => request.listing_ids.includes(item.listing_id));
  const refunded = request.status === "refunded";
  return (
    <>
      <Text style={styles.text}>
        {refunded
          ? isSeller
            ? `The pieces are back with you, and the buyer was refunded ${formatPrice(request.refund_pence ?? 0)}.`
            : `The pieces are back with the seller, and you were refunded ${formatPrice(request.refund_pence ?? 0)}.`
          : isSeller
            ? "The buyer is returning these for a change of mind. They're refunded once the pieces are back with you."
            : "You're returning these. You're refunded once they're back with the seller."}
      </Text>
      <View style={styles.card}>
        {pieces.map((item) => (
          <Row key={item.listing_id} label={item.title} pence={item.price_pence} />
        ))}
        {request.postage_refund_pence > 0 ? <Row label="Original postage" pence={request.postage_refund_pence} /> : null}
        <Row label="Return postage" pence={-request.return_postage_pence} />
        <View style={styles.divider} />
        <Row label={isSeller ? "Refund to the buyer" : "Your refund"} pence={request.refund_pence ?? 0} strong />
      </View>
      {!refunded ? (
        <ReturnBooking orderId={details.id} shipment={details.return_shipment} isSeller={isSeller} userId={userId} onChanged={onChanged} />
      ) : null}
    </>
  );
}

function Row({ label, pence, strong = false }: { label: string; pence: number; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.text, styles.grow]}>{label}</Text>
      <Text style={strong ? styles.strong : styles.text}>{pence < 0 ? `less ${formatPrice(-pence)}` : formatPrice(pence)}</Text>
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
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  strong: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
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
  card: {
    gap: 8,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  grow: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
});
