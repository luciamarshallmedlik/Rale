import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { groupByDay } from "@/components/arrange-delivery";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { AddressForm } from "@/components/delivery-speeds";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { formatDay, formatWindow } from "@/lib/delivery";
import { bookReturn, getReturnSlots, returnProgress, type ReturnShipment } from "@/lib/disputes";
import { getSellerSettings, type SellerSettings } from "@/lib/seller";

type Props = { orderId: string; shipment: ReturnShipment | null; isSeller: boolean; userId: string; onChanged: () => void };

/** A return going back, after a dispute or a change of mind: the buyer books the courier, the seller makes sure
 * there's an address, and both see where it is. */
export function ReturnBooking({ orderId, shipment, isSeller, userId, onChanged }: Props) {
  if (shipment) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>Return</Text>
        <Text style={styles.text}>
          Courier collects from the buyer {formatDay(shipment.collection_starts_at)}, {formatWindow(shipment.collection_starts_at)}.
        </Text>
        <Text style={styles.strong}>{returnProgress(shipment.tracking, isSeller)}</Text>
      </View>
    );
  }
  return isSeller ? <SellerAddress userId={userId} /> : <BuyerBooking orderId={orderId} onBooked={onChanged} />;
}

function SellerAddress({ userId }: { userId: string }) {
  const [settings, setSettings] = useState<SellerSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getSellerSettings(userId).then((result) => {
      if (!current) {
        return;
      }
      if (result.ok) {
        setSettings(result.value);
      } else {
        setError(result.message);
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  if (error) {
    return <FormError message={error} />;
  }
  if (!settings) {
    return null;
  }
  if (!settings.collection_postcode) {
    return (
      <AddressForm
        settings={settings}
        note="Add the address the return comes back to, so the buyer can book the courier."
        onSaved={() => getSellerSettings(userId).then((result) => result.ok && setSettings(result.value))}
      />
    );
  }
  return <Text style={styles.muted}>Waiting for the buyer to book the courier. It comes back to your address.</Text>;
}

function BuyerBooking({ orderId, onBooked }: { orderId: string; onBooked: () => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState<"slots" | "book" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadSlots() {
    setBusy("slots");
    setError(null);
    const result = await getReturnSlots(orderId);
    setBusy(null);
    if (result.ok) {
      setSlots(result.value);
    } else {
      setError(result.message);
    }
  }

  async function book() {
    if (!slot) {
      return;
    }
    setBusy("book");
    setError(null);
    const result = await bookReturn(orderId, slot);
    setBusy(null);
    if (result.ok) {
      onBooked();
    } else {
      setError(result.message);
    }
  }

  if (!slots) {
    return (
      <View style={styles.actions}>
        <Text style={styles.text}>A courier collects from you and takes it back to the seller.</Text>
        <Button label="Book the return courier" onPress={loadSlots} busy={busy === "slots"} />
        <FormError message={error} />
      </View>
    );
  }
  const days = groupByDay(slots);
  return (
    <View style={styles.actions}>
      {days.length === 0 ? <Text style={styles.text}>There are no collection times left today. Try again tomorrow.</Text> : null}
      {days.map(({ day, slots: times }) => (
        <View key={day} style={styles.day}>
          <Text style={styles.label}>{day}</Text>
          <View style={styles.chips}>
            {times.map((start) => (
              <Chip key={start} label={formatWindow(start)} selected={slot === start} onPress={() => setSlot(start)} />
            ))}
          </View>
        </View>
      ))}
      <FormError message={error} />
      {days.length > 0 ? <Button label="Book collection" onPress={book} busy={busy === "book"} disabled={!slot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 6,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  actions: {
    gap: 10,
  },
  day: {
    gap: 6,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  strong: {
    fontFamily: fonts.body,
    fontSize: 15,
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
});
