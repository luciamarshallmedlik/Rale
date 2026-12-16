import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { MessageButton } from "@/components/message-button";
import { TrackingSteps } from "@/components/tracking-steps";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { canOpenDispute } from "@/lib/disputes";
import { canReturnForChangeOfMind } from "@/lib/returns";
import { formatArrival, getOrder, openPaymentPage, type Order, payForRequest } from "@/lib/checkout";
import { formatPrice } from "@/lib/listings";
import { formatDeadline } from "@/lib/notifications";

// Stripe tells the server about the payment a moment after the buyer comes back, so keep asking for a while.
const CHECK_EVERY_MS = 2000;
const CHECKS = 30;

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; order: Order | null; gaveUp: boolean };

export default function OrderScreen() {
  // "paying" means the buyer is back from Stripe, so an accepted request is about to be paid for.
  const { id, paying } = useLocalSearchParams<{ id: string; paying?: string }>();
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
      const status = result.value?.status;
      const waiting = status === "awaiting_payment" || (status === "accepted" && paying === "1");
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
  }, [id, paying]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.order ? <Text style={styles.text}>We couldn&apos;t find that order.</Text> : null}
        {state.status === "loading" || (state.status === "loaded" && waitingForPayment(state.order, paying)) ? (
          <Waiting gaveUp={state.status === "loaded" && state.gaveUp} />
        ) : null}
        {state.status === "loaded" && state.order?.status === "placed" ? <Placed order={state.order} /> : null}
        {state.status === "loaded" && state.order?.status === "cancelled" ? <Cancelled /> : null}
        {state.status === "loaded" && state.order && isRequest(state.order) && !waitingForPayment(state.order, paying) ? (
          <Request order={state.order} />
        ) : null}
        {state.status === "loaded" && state.order && (state.order.status === "payment_failed" || state.order.status === "expired") ? (
          <NotPlaced order={state.order} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function waitingForPayment(order: Order | null, paying: string | undefined): boolean {
  return order?.status === "awaiting_payment" || (order?.status === "accepted" && paying === "1");
}

function isRequest(order: Order): boolean {
  return order.status === "requested" || order.status === "accepted" || order.status === "declined" || order.status === "lapsed";
}

/** A same day or next day request: waiting for the seller, accepted and ready to pay, or not going ahead. */
function Request({ order }: { order: Order }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const speed = order.delivery_speed === "same_day" ? "same day" : "next day";
  const now = new Date();

  async function pay() {
    setBusy(true);
    setError(null);
    const result = await payForRequest(order.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    await openPaymentPage(result.value, order.id);
  }

  if (order.status === "accepted" && order.pay_by && new Date(order.pay_by) > now) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.notPlaced}>
          Request accepted
        </Text>
        <Text style={styles.text}>
          The seller accepted {speed} delivery. Pay by {formatDeadline(order.pay_by)} to place your order. Arrives{" "}
          {formatArrival(order.arrives_on)}.
        </Text>
        {order.order_items.map((item) => (
          <Row key={item.listing_id} label={item.title} pence={item.price_pence} />
        ))}
        <Row label="Postage" pence={order.postage_pence} />
        <Row label="Buyer protection fee" pence={order.fee_pence} />
        <View style={styles.divider} />
        <Row label="Total" pence={order.total_pence ?? order.items_pence + order.postage_pence + order.fee_pence} large />
        <FormError message={error} />
        <Button label={`Pay ${formatPrice(order.total_pence ?? order.items_pence + order.postage_pence + order.fee_pence)}`} onPress={pay} busy={busy} />
      </View>
    );
  }
  if (order.status === "requested" && order.confirm_by && new Date(order.confirm_by) > now) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.notPlaced}>
          Request sent
        </Text>
        <Text style={styles.text}>
          The seller has until {formatDeadline(order.confirm_by)} to accept {speed} delivery. Your pieces are held for you, and
          you&apos;ll pay once they accept. We&apos;ll tell you in your inbox.
        </Text>
      </View>
    );
  }
  const reason =
    order.status === "declined"
      ? `The seller can't send it ${speed}.`
      : order.status === "requested" || (order.status === "lapsed" && !order.pay_by)
        ? "The seller didn't answer in time."
        : "The time to pay has passed.";
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.notPlaced}>
        Not going ahead
      </Text>
      <Text style={styles.text}>
        {reason} You haven&apos;t been charged, and you can check out with standard delivery instead.
      </Text>
      <Button label="Back to bag" onPress={() => router.replace("/bag")} />
    </View>
  );
}

function Cancelled() {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.notPlaced}>
        Order cancelled
      </Text>
      <Text style={styles.text}>
        The seller didn&apos;t confirm your order in time, so we cancelled it and refunded you in full. It can take up to 10 days to
        show on your statement.
      </Text>
      <Button label="Keep shopping" onPress={() => router.replace("/shop")} />
    </View>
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
      <TrackingSteps shipment={order.shipment} />
      <View style={styles.card}>
        {order.order_items.map((item) => (
          <Row key={item.listing_id} label={item.title} pence={item.price_pence} />
        ))}
        <Row label="Postage" pence={order.postage_pence} />
        <Row label="Buyer protection fee" pence={order.fee_pence} />
        <View style={styles.divider} />
        <Row label="Total paid" pence={order.total_pence ?? order.items_pence + order.postage_pence + order.fee_pence} large />
      </View>
      <MessageButton about={{ orderId: order.id }} label="Message the seller" />
      {order.dispute ? (
        <Button label="View the problem you reported" variant="secondary" onPress={() => router.push(`/dispute/${order.id}`)} />
      ) : null}
      {!order.dispute && !order.change_of_mind_return && canOpenDispute(order.shipment?.delivered_at ?? null, new Date()) ? (
        <Button label="Report a problem" variant="secondary" onPress={() => router.push(`/report-problem/${order.id}`)} />
      ) : null}
      {order.change_of_mind_return ? (
        <Button label="View your return" variant="secondary" onPress={() => router.push(`/return/${order.id}`)} />
      ) : null}
      {!order.dispute && !order.change_of_mind_return && canReturnForChangeOfMind(order.from_business, order.shipment?.delivered_at ?? null, new Date()) ? (
        <Button label="Return for a change of mind" variant="secondary" onPress={() => router.push(`/return/${order.id}`)} />
      ) : null}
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
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 60,
    lineHeight: 64,
    color: colors.ink,
  },
  notPlaced: {
    ...italicRoom,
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
