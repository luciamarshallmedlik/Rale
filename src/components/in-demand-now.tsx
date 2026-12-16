import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { saleRowStyles as styles } from "@/components/my-sales";
import { EXAMPLE_IN_DEMAND } from "@/constants/examples";
import { colors, fonts } from "@/constants/theme";
import { formatPrice, photoUrl } from "@/lib/listings";
import type { InDemand } from "@/lib/seller";

/** S8: the categories people across RALE are saving and buying most, and the range they sell for. */
export function InDemandNow({ items, error }: { items: InDemand[]; error: string | null }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        In demand <Text style={styles.headingSerif}>now</Text>
      </Text>
      {error ? <Text style={styles.muted}>{error}</Text> : null}
      {!error && items.length === 0 ? (
        <>
          <View style={[styles.card, { opacity: EXAMPLE_OPACITY }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {EXAMPLE_IN_DEMAND.map((example, index) => (
              <View key={example.category} style={[styles.row, index > 0 && styles.rowLine]}>
                <View style={styles.thumb}>
                  {example.photo ? <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
                </View>
                <Text numberOfLines={1} style={[styles.title, styles.text]}>
                  {example.category}
                </Text>
                <Text style={[styles.pill, own.change]}>{example.change}</Text>
                <Text style={styles.price}>
                  <Text style={own.low}>{example.low}</Text> → {example.high}
                </Text>
              </View>
            ))}
          </View>
          <View style={own.note}>
            <ExampleTag inline />
            <Text style={[styles.muted, own.noteText]}>Not enough saves and sales on RALE yet to show what’s in demand. Check back soon.</Text>
          </View>
        </>
      ) : null}
      {items.length > 0 ? (
        <View style={styles.card}>
          {items.map((item, index) => (
            <View
              key={item.category}
              accessible
              accessibilityLabel={`${item.category}, ${change(item)}${range(item) ? `, sells for ${range(item)}` : ""}`}
              style={[styles.row, index > 0 && styles.rowLine]}
            >
              <View style={styles.thumb}>
                {item.photoPath ? <Image source={photoUrl(item.photoPath)} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
              </View>
              <Text numberOfLines={1} style={[styles.title, styles.text]}>
                {item.category}
              </Text>
              <Text style={[styles.pill, own.change]}>{change(item)}</Text>
              {item.lowPence !== null && item.highPence !== null ? (
                <Text style={styles.price}>
                  <Text style={own.low}>{formatPrice(item.lowPence)}</Text> → {formatPrice(item.highPence)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function change(item: InDemand): string {
  return item.changePercent === null ? "New" : `${item.changePercent > 0 ? "+" : ""}${item.changePercent}%`;
}

function range(item: InDemand): string | null {
  return item.lowPence === null || item.highPence === null ? null : `${formatPrice(item.lowPence)} to ${formatPrice(item.highPence)}`;
}

const own = StyleSheet.create({
  change: { overflow: "hidden", fontFamily: fonts.body, fontSize: 11, color: colors.ink, backgroundColor: colors.highlight },
  note: { flexDirection: "row", alignItems: "center", gap: 8 },
  noteText: { flex: 1 },
  low: { color: colors.muted },
});
