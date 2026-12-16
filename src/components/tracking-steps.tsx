import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import type { Database } from "@/lib/database.types";

type Stage = Database["public"]["Enums"]["tracking_stage"];
type Method = Database["public"]["Enums"]["shipment_method"];

type Props = { shipment: { method: Method; tracking: Stage } | null };

const ORDER: Stage[] = ["booked", "collected", "out_for_delivery", "delivered"];

/** O4: where the parcel is, from Paid to Delivered. Shown to buyer and seller alike. */
export function TrackingSteps({ shipment }: Props) {
  const reached = shipment ? ORDER.indexOf(shipment.tracking === "failed" ? "out_for_delivery" : shipment.tracking) + 1 : 0;
  const steps = [
    "Paid",
    shipment?.method === "drop_off" ? "Awaiting drop off" : "Collection booked",
    "Collected",
    "Out for delivery",
    shipment?.tracking === "failed" ? "Delivery failed" : "Delivered",
  ];
  return (
    <View style={styles.card} accessibilityLabel={`Tracking: ${steps[reached]}`}>
      <Text style={styles.title}>Tracking</Text>
      {steps.map((label, index) => {
        const done = index <= reached;
        const failed = shipment?.tracking === "failed" && index === steps.length - 1;
        return (
          <View key={label} style={styles.step}>
            <View style={[styles.dot, done && styles.dotDone, failed && styles.dotFailed]} />
            <Text style={[styles.label, !done && !failed && styles.labelTodo]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 26,
    lineHeight: 30,
    color: colors.ink,
  },
  step: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  dotDone: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  dotFailed: {
    borderColor: colors.error,
    backgroundColor: colors.error,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  labelTodo: {
    color: colors.muted,
  },
});
