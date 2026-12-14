import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import type { ListingDetail } from "@/lib/listings";
import { colourSwatch } from "@/lib/wardrobe";

// Best first, as in the Sell flow's list. The bar fills one segment less for each step down.
const CONDITIONS = ["New with tags", "Excellent", "Very good", "Good", "Fair"];

/** The prototype's details card: condition bar and colour swatches, then size, brand, material and category. */
export function ListingFacts({ listing }: { listing: ListingDetail }) {
  const step = listing.condition ? CONDITIONS.indexOf(listing.condition) : -1;
  const facts = [
    { label: "Size", value: listing.size },
    { label: "Brand", value: listing.brand?.name },
    { label: "Material", value: listing.fabric },
    { label: "Category", value: listing.category },
  ].filter((fact) => fact.value);

  return (
    <View style={styles.card}>
      <View style={styles.pair}>
        <View style={styles.cell}>
          <Text style={styles.label}>Condition</Text>
          {step >= 0 ? (
            <View style={styles.bars}>
              {CONDITIONS.map((condition, index) => (
                <View key={condition} style={[styles.bar, 4 - index >= step && styles.barFilled]} />
              ))}
            </View>
          ) : null}
          <Text style={[styles.value, step >= 0 && styles.underBars]}>{listing.condition ?? "Not given"}</Text>
        </View>
        <View style={styles.cell}>
          <Text style={styles.label}>Colour</Text>
          <View style={styles.colours}>
            {listing.colours.map((colour) => (
              <View key={colour} style={styles.colour}>
                <View style={[styles.swatch, { backgroundColor: colourSwatch(colour) ?? colors.placeholder }]} />
                <Text style={styles.value}>{colour}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      {facts.length > 0 ? <View style={styles.divider} /> : null}
      <View style={styles.grid}>
        {facts.map((fact) => (
          <View key={fact.label} style={styles.gridCell}>
            <Text style={styles.label}>{fact.label}</Text>
            <Text style={styles.value}>{fact.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 20,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  pair: {
    flexDirection: "row",
    gap: 20,
  },
  cell: {
    flex: 1,
  },
  label: {
    marginBottom: 8,
    fontFamily: fonts.body,
    fontSize: 12,
    letterSpacing: 1.4,
    color: colors.muted,
  },
  bars: {
    flexDirection: "row",
    gap: 4,
  },
  bar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.line,
  },
  barFilled: {
    backgroundColor: colors.ink,
  },
  underBars: {
    marginTop: 8,
  },
  value: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  colours: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  colour: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(21,20,19,0.12)",
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 18,
  },
  gridCell: {
    width: "50%",
    paddingRight: 20,
  },
});
