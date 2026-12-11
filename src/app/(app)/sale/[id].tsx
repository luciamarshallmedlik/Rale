import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { ArrangeDelivery, ShipmentCard } from "@/components/arrange-delivery";
import { FormError } from "@/components/form-error";
import { MessageButton } from "@/components/message-button";
import { TrackingSteps } from "@/components/tracking-steps";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { formatArrival } from "@/lib/checkout";
import { formatPrice } from "@/lib/listings";
import { formatDeadline, getSale, type Sale, saleDelivery } from "@/lib/notifications";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; sale: Sale | null };

/** What a seller sees about one of their sales: what sold, where it goes, and when to confirm by. */
export default function SaleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loaded, setLoaded] = useState<{ id: string; state: LoadState } | null>(null);

  const [reloads, setReloads] = useState(0);
  const reload = useCallback(() => setReloads((count) => count + 1), []);

  useEffect(() => {
    let current = true;
    getSale(id).then((result) => {
      if (current) {
        setLoaded({ id, state: result.ok ? { status: "loaded", sale: result.value } : { status: "error", message: result.message } });
      }
    });
    return () => {
      current = false;
    };
  }, [id, reloads]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.sale ? <Text style={styles.text}>We couldn&apos;t find that sale.</Text> : null}
        {state.status === "loaded" && state.sale ? <SaleDetails sale={state.sale} onArranged={reload} /> : null}
      </View>
    </ScrollView>
  );
}

function SaleDetails({ sale, onArranged }: { sale: Sale; onArranged: () => void }) {
  const now = new Date();
  const answerOpen = !sale.shipment && sale.confirm_by !== null && new Date(sale.confirm_by) > now;
  const awaitingPayment = sale.status === "accepted" && sale.pay_by !== null && new Date(sale.pay_by) > now;
  const isRequest = sale.status === "requested" || sale.status === "accepted" || sale.status === "declined" || sale.status === "lapsed";
  const speed = sale.delivery_speed === "same_day" ? "Same day" : "Next day";
  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {isRequest ? "Request" : "Sold"}
      </Text>
      <Text style={styles.muted}>Order {sale.order_number}</Text>
      {sale.status === "placed" && sale.shipment ? <TrackingSteps shipment={sale.shipment} /> : null}
      {sale.shipment && ((sale.status === "placed" && sale.shipment.tracking === "booked") || awaitingPayment) ? (
        <ShipmentCard shipment={sale.shipment} />
      ) : null}
      {awaitingPayment && sale.pay_by ? (
        <Text style={styles.text}>You accepted. The buyer has until {formatDeadline(sale.pay_by)} to pay, and we&apos;ll tell you when they do.</Text>
      ) : null}
      {(sale.status === "accepted" && !awaitingPayment) || (sale.status === "lapsed" && sale.pay_by) ? (
        <Text style={styles.text}>The buyer didn&apos;t pay in time, so this sale isn&apos;t going ahead.</Text>
      ) : null}
      {sale.status === "declined" ? <Text style={styles.text}>You declined this request.</Text> : null}
      {sale.status === "cancelled" ? (
        <Text style={styles.text}>
          This sale was cancelled because it wasn&apos;t confirmed in time. The buyer was refunded and your pieces are back on sale.
        </Text>
      ) : null}
      {(sale.status === "requested" && !answerOpen) || (sale.status === "lapsed" && !sale.pay_by) ? <Text style={styles.text}>This request wasn&apos;t answered in time.</Text> : null}
      {sale.status === "placed" && !sale.shipment && !answerOpen ? (
        <Text style={styles.text}>The deadline to confirm this sale has passed.</Text>
      ) : null}
      {(sale.status === "requested" || sale.status === "placed") && answerOpen && sale.confirm_by ? (
        <View style={[styles.card, styles.cardHighlight]}>
          <Text style={styles.cardTitle}>
            {sale.status === "requested" ? "Answer" : "Confirm"} by {formatDeadline(sale.confirm_by)}
          </Text>
          <Text style={styles.text}>
            {sale.status === "requested"
              ? `The buyer asked for ${speed.toLowerCase()} delivery. Accept by booking a collection or choosing to drop it off, and they'll then pay. If you decline, they can choose standard instead.`
              : "Book a collection or choose to drop it off by then. Otherwise the order is cancelled and the buyer refunded."}
          </Text>
          <ArrangeDelivery orderId={sale.id} onArranged={onArranged} canDecline={sale.status === "requested"} />
        </View>
      ) : null}
      {sale.status === "placed" || sale.status === "requested" || sale.status === "accepted" ? (
        <MessageButton about={{ orderId: sale.id }} label="Message the buyer" />
      ) : null}
      {sale.change_of_mind_return ? (
        <Button label="See the return" onPress={() => router.push(`/return/${sale.id}`)} />
      ) : null}
      {sale.dispute ? (
        <Button label="See the buyer's problem and answer" onPress={() => router.push(`/dispute/${sale.id}`)} />
      ) : null}
      <View style={styles.card}>
        {sale.order_items.map((item) => (
          <View key={item.listing_id} style={styles.row}>
            <Text style={[styles.text, styles.grow]}>{item.title}</Text>
            <Text style={styles.text}>{formatPrice(item.price_pence)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={[styles.strong, styles.grow]}>Your payout</Text>
          <Text style={styles.strong}>{formatPrice(sale.items_pence)}</Text>
        </View>
        <Text style={styles.muted}>Paid 2 days after delivery.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.text}>{saleDelivery(sale)}</Text>
        <Text style={styles.muted}>Arrives {formatArrival(sale.arrives_on)}</Text>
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
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 34,
    lineHeight: 40,
    color: colors.ink,
  },
  card: {
    gap: 10,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardHighlight: {
    borderWidth: 1,
    borderColor: colors.ink,
  },
  cardTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 26,
    lineHeight: 30,
    color: colors.ink,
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
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  strong: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
});
