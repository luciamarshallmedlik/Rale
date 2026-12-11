import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { formatArrival, getOrder, type Order } from "@/lib/checkout";
import { formatPrice } from "@/lib/listings";

// Stripe tells the server about the payment a moment after the buyer comes back, so keep asking for a while.
const CHECK_EVERY_MS = 2000;
const CHECKS = 30;

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; order: Order | null; gaveUp: boolean };

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loaded, setLoaded] = useState<{ id: string; state: LoadState } | null>(null);

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check(attempt: number) {
      const result = await getOrder(id);
      if (!current) {
        return;
      }
      if (!result.ok) {
        setLoaded({ id, state: { status: "error", message: result.message } });
        return;
      }
      const waiting = result.value?.status === "awaiting_payment";
      setLoaded({ id, state: { status: "loaded", order: result.value, gaveUp: waiting && attempt >= CHECKS } });
      if (waiting && attempt < CHECKS) {
        timer = setTimeout(() => check(attempt + 1), CHECK_EVERY_MS);
      }
    }

    check(1);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.order ? <Text style={styles.text}>We couldn&apos;t find that order.</Text> : null}
        {state.status === "loading" || (state.status === "loaded" && state.order?.status === "awaiting_payment") ? (
          <Waiting gaveUp={state.status === "loaded" && state.gaveUp} />
        ) : null}
        {state.status === "loaded" && state.order?.status === "placed" ? <Placed order={state.order} /> : null}
        {state.status === "loaded" && state.order && (state.order.status === "payment_failed" || state.order.status === "expired") ? (
          <NotPlaced order={state.order} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function Waiting({ gaveUp }: { gaveUp: boolean }) {
  return (
    <View style={styles.centred}>
      {gaveUp ? null : <ActivityIndicator color={colors.ink} />}
      <Text style={styles.text}>
        {gaveUp
          ? "We're still waiting to hear about your payment. Check back in a few minutes."
          : "Confirming your payment…"}
      </Text>
    </View>
  );
}

function Placed({ order }: { order: Order }) {
  return (
    <>
      <View style={styles.centred}>
        <View style={styles.tick}>
          <Icon name="check" size={28} color={colors.ink} />
        </View>
        <Text accessibilityRole="header" style={styles.headline}>
          Order placed
        </Text>
        <Text style={styles.muted}>
          Order {order.order_number}. Arrives {formatArrival(order.arrives_on)}.
        </Text>
      </View>
      <View style={styles.card}>
        {order.order_items.map((item) => (
          <Row key={item.listing_id} label={item.title} pence={item.price_pence} />
        ))}
        <Row label="Postage" pence={order.postage_pence} />
        <Row label="Buyer protection fee" pence={order.fee_pence} />
        <View style={styles.divider} />
        <Row label="Total paid" pence={order.total_pence ?? order.items_pence + order.postage_pence + order.fee_pence} large />
      </View>
      <Button label="Keep shopping" onPress={() => router.replace("/shop")} />
      <Button label="Back to bag" variant="secondary" onPress={() => router.replace("/bag")} />
    </>
  );
}

function NotPlaced({ order }: { order: Order }) {
  const reason =
    order.status === "expired"
      ? "Your checkout timed out before you paid."
      : `${order.unavailable_titles.join(", ")} sold before your payment went through.`;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.notPlaced}>
        Payment didn&apos;t go through
      </Text>
      <Text style={styles.text}>{reason} You haven&apos;t been charged.</Text>
      <Button label="Back to bag" onPress={() => router.replace("/bag")} />
    </View>
  );
}

function Row({ label, pence, large }: { label: string; pence: number; large?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.text, styles.rowLabel, large && styles.large]}>{label}</Text>
      <Text style={[styles.text, large && styles.large]}>{formatPrice(pence)}</Text>
    </View>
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
  centred: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 24,
  },
  tick: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 32,
    backgroundColor: colors.highlight,
  },
  headline: {
    fontFamily: fonts.serifItalic,
    fontSize: 60,
    lineHeight: 64,
    color: colors.ink,
  },
  notPlaced: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
    textAlign: "center",
  },
  card: {
    gap: 10,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowLabel: {
    flex: 1,
  },
  large: {
    fontSize: 17,
  },
});
