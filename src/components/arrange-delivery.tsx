import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { AddressForm } from "@/components/delivery-speeds";
import { FormError } from "@/components/form-error";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { arrangeDelivery, type CollectionChoices, declineRequest, formatDay, formatWindow, getCollectionChoices } from "@/lib/delivery";
import type { Sale } from "@/lib/notifications";
import { NEW_SELLER_SETTINGS } from "@/lib/seller";

type Props = { orderId: string; onArranged: () => void; canDecline?: boolean };

/** O2: the seller books a 2-hour collection window, or chooses to drop the parcel off. A request can also be declined. */
export function ArrangeDelivery({ orderId, onArranged, canDecline = false }: Props) {
  const [choices, setChoices] = useState<CollectionChoices | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState<"collection" | "drop_off" | "slots" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadChoices() {
    setBusy("slots");
    setError(null);
    const result = await getCollectionChoices(orderId);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setChoices(result.value);
  }

  async function arrange(startsAt: string | null) {
    setBusy(startsAt ? "collection" : "drop_off");
    setError(null);
    const result = await arrangeDelivery(orderId, startsAt);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onArranged();
  }

  async function decline() {
    setBusy("decline");
    setError(null);
    const result = await declineRequest(orderId);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onArranged();
  }

  if (!choices) {
    return (
      <View style={styles.container}>
        <FormError message={error} />
        <Button label="Book a collection" onPress={loadChoices} busy={busy === "slots"} disabled={busy !== null} />
        <Button label="I'll drop it off" variant="secondary" onPress={() => arrange(null)} busy={busy === "drop_off"} disabled={busy !== null} />
        {canDecline ? <Button label="Decline request" variant="secondary" onPress={decline} busy={busy === "decline"} disabled={busy !== null} /> : null}
      </View>
    );
  }

  if (!choices.hasCollectionAddress) {
    return (
      <AddressForm
        settings={NEW_SELLER_SETTINGS}
        note="Add the address couriers collect from."
        onSaved={loadChoices}
        onCancel={() => setChoices(null)}
      />
    );
  }

  const days = groupByDay(choices.slots);
  return (
    <View style={styles.container}>
      {busy === "slots" ? <ActivityIndicator color={colors.ink} /> : null}
      {days.length === 0 ? <Text style={styles.text}>There are no collection times left. Choose to drop it off instead.</Text> : null}
      {days.map(({ day, slots }) => (
        <View key={day} style={styles.day}>
          <Text style={styles.dayLabel}>{day}</Text>
          <View style={styles.slots}>
            {slots.map((start) => (
              <Chip key={start} label={formatWindow(start)} selected={slot === start} onPress={() => setSlot(start)} />
            ))}
          </View>
        </View>
      ))}
      <FormError message={error} />
      {days.length > 0 ? (
        <Button
          label="Book collection"
          onPress={() => slot && arrange(slot)}
          busy={busy === "collection"}
          disabled={!slot || busy !== null}
        />
      ) : null}
      <Button label="I'll drop it off instead" variant="secondary" onPress={() => arrange(null)} busy={busy === "drop_off"} disabled={busy !== null} />
    </View>
  );
}

/** Collection windows grouped under the day they fall on. */
export function groupByDay(slots: string[]): { day: string; slots: string[] }[] {
  const days: { day: string; slots: string[] }[] = [];
  for (const start of slots) {
    const day = formatDay(start);
    const last = days[days.length - 1];
    if (last?.day === day) {
      last.slots.push(start);
    } else {
      days.push({ day, slots: [start] });
    }
  }
  return days;
}

/** How the parcel leaves the seller, with the code the courier scans. Until M4 the code is a stand-in. */
export function ShipmentCard({ shipment }: { shipment: NonNullable<Sale["shipment"]> }) {
  const collection = shipment.method === "collection" && shipment.collection_starts_at;
  return (
    <View style={[styles.card, styles.cardHighlight]}>
      <Text style={styles.cardTitle}>{collection ? "Collection booked" : "Drop it off"}</Text>
      <Text style={styles.text}>
        {shipment.collection_starts_at
          ? `${formatDay(shipment.collection_starts_at)}, ${formatWindow(shipment.collection_starts_at)}. Have the parcel ready and show the courier this code.`
          : `Take it to a CitySprint service centre by ${shipment.drop_off_by ? formatDay(`${shipment.drop_off_by}T12:00:00Z`) : "the deadline"} and show them this code.`}
      </Text>
      <View style={styles.code}>
        <QRCode value={shipment.courier_reference} size={160} color={colors.ink} backgroundColor={colors.surface} />
        <Text style={styles.reference}>{shipment.courier_reference}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  day: {
    gap: 8,
  },
  dayLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  slots: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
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
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 26,
    lineHeight: 30,
    color: colors.ink,
  },
  code: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  reference: {
    fontFamily: fonts.body,
    fontSize: 15,
    letterSpacing: 1,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
});
