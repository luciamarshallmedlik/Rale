import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, photoUrl } from "@/lib/listings";
import { type MySale, saleStage } from "@/lib/seller";

/** S8: the prototype's "Your sales" list. Each sale opens its sale page. */
export function MySales({ sales }: { sales: MySale[] }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Your <Text style={styles.headingSerif}>sales</Text>
      </Text>
      {sales.map((sale) => {
        const first = sale.order_items[0];
        const title = sale.order_items.length > 1 ? `${first?.title ?? ""} and ${sale.order_items.length - 1} more` : (first?.title ?? "");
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
            style={styles.row}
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
            <View style={styles.end}>
              <Text style={[styles.stage, stage === "To post" && styles.toPost]}>{stage}</Text>
              <Text style={styles.price}>{formatPrice(sale.items_pence)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
    marginTop: 16,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
  },
  headingSerif: {
    fontFamily: fonts.serifItalic,
    fontSize: 25,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  thumb: {
    width: 48,
    height: 60,
    borderRadius: radius.photo,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  end: {
    alignItems: "flex-end",
    gap: 2,
  },
  stage: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  toPost: {
    color: colors.ink,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
});
