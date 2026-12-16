import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { EXAMPLE_SALES } from "@/constants/examples";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, photoUrl } from "@/lib/listings";
import { type MySale, saleStage } from "@/lib/seller";

const SHOWN = 6;

/** S8: the prototype's "Your sales" list. Each sale opens its sale page. Before my first sale, faded examples show what will appear. */
export function MySales({ sales }: { sales: MySale[] }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Your <Text style={styles.headingSerif}>sales</Text>
      </Text>
      {sales.length === 0 ? (
        <>
          <View style={[styles.card, { opacity: EXAMPLE_OPACITY }]}>
            {EXAMPLE_SALES.map((example, index) => (
              <View key={example.title} style={[styles.row, index > 0 && styles.rowLine]}>
                <View style={styles.thumb}>
                  {example.photo ? <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
                </View>
                <View style={styles.text}>
                  <Text numberOfLines={1} style={styles.title}>
                    {example.title}
                  </Text>
                  <Text style={styles.muted}>{example.date}</Text>
                </View>
                <Text style={[styles.stage, stageColour(example.stage)]}>{example.stage}</Text>
                <Text style={styles.price}>{example.price}</Text>
              </View>
            ))}
          </View>
          <View style={styles.note}>
            <ExampleTag inline />
            <Text style={styles.muted}>Your sales will appear here.</Text>
          </View>
        </>
      ) : (
        <View style={styles.card}>
          {sales.slice(0, SHOWN).map((sale, index) => {
            const first = sale.order_items[0];
            const title =
              sale.order_items.length > 1 ? `${first?.title ?? ""} and ${sale.order_items.length - 1} more` : (first?.title ?? "");
            const date = sale.placed_at
              ? new Date(sale.placed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })
              : "";
            const stage = saleStage(sale);
            return (
              <Pressable
                key={sale.id}
                accessibilityRole="link"
                accessibilityLabel={`${title}, ${stage}, ${formatPrice(sale.items_pence)}`}
                onPress={() => router.push(`/sale/${sale.id}`)}
                style={[styles.row, index > 0 && styles.rowLine]}
              >
                <View style={styles.thumb}>
                  {first?.listing?.front_photo_path ? (
                    <Image source={photoUrl(first.listing.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
                  ) : null}
                </View>
                <View style={styles.text}>
                  <Text numberOfLines={1} style={styles.title}>
                    {title}
                  </Text>
                  <Text style={styles.muted}>{date}</Text>
                </View>
                <Text style={[styles.stage, stageColour(stage)]}>{stage}</Text>
                <Text style={styles.price}>{formatPrice(sale.items_pence)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** As in the prototype: To post stands out in olive, Shipped is sage, everything else grey. */
function stageColour(stage: string) {
  if (stage === "To post") {
    return styles.toPost;
  }
  return stage === "Shipped" ? styles.shipped : null;
}

// Shared with In demand now, which uses the same rows.
export const saleRowStyles = StyleSheet.create({
  section: { gap: 14 },
  heading: { fontFamily: fonts.body, fontSize: 20, lineHeight: 26, textTransform: "uppercase", color: colors.ink },
  headingSerif: { fontFamily: fonts.serifItalic, fontSize: 25, textTransform: "none" },
  card: { paddingHorizontal: 14, paddingVertical: 2, borderRadius: 14, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  thumb: { width: 36, height: 48, borderRadius: 6, overflow: "hidden", backgroundColor: colors.placeholder },
  text: { flex: 1, gap: 1 },
  title: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  pill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "#E3DDD3" },
  price: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
});

const styles = {
  ...saleRowStyles,
  ...StyleSheet.create({
    stage: { ...saleRowStyles.pill, overflow: "hidden", fontFamily: fonts.body, fontSize: 11, color: colors.ink },
    toPost: { backgroundColor: colors.highlight },
    shipped: { backgroundColor: colors.sage },
    note: { flexDirection: "row", alignItems: "center", gap: 8 },
  }),
};
