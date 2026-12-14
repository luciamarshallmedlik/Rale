import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";

const STATUS_LABELS: Record<string, string> = {
  live: "For sale",
  unavailable: "Unavailable",
  sold: "Sold",
};

/** S6 and S8: the prototype's "Listed for sale" row, with view counts. Tapping a piece edits it; a sold piece opens its listing page. */
export function MyListings({ listings, views, isWide }: { listings: ListingSummary[]; views: Map<string, number>; isWide: boolean }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Listed for <Text style={styles.headingSerif}>sale</Text>
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {listings.map((listing) => {
          const viewCount = views.get(listing.id) ?? 0;
          const viewText = `${viewCount} ${viewCount === 1 ? "view" : "views"}`;
          const status = listing.removed_at ? "Removed by RALE" : (STATUS_LABELS[listing.status] ?? "");
          const price = listing.price_pence === null ? "" : formatPrice(listing.price_pence);
          return (
            <Pressable
              key={listing.id}
              accessibilityRole="link"
              accessibilityLabel={`${listing.title}, ${price}, ${status}${listing.status === "live" && !listing.removed_at ? `, ${viewText}` : ""}`}
              onPress={() => router.push(listing.status === "sold" ? `/listing/${listing.id}` : `/edit-listing/${listing.id}`)}
              style={[styles.card, isWide && styles.cardWide]}
            >
              <View style={styles.photo}>
                {listing.front_photo_path ? (
                  <Image
                    source={photoUrl(listing.front_photo_path)}
                    contentFit="cover"
                    style={[StyleSheet.absoluteFill, listing.status !== "live" && styles.faded]}
                  />
                ) : null}
              </View>
              <Text numberOfLines={1} style={styles.title}>
                {listing.title}
              </Text>
              <View style={styles.details}>
                <Text style={styles.price}>{price}</Text>
                <Text style={styles.status}>{listing.status === "live" && !listing.removed_at ? viewText : status}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 14,
    marginTop: 16,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 22,
    lineHeight: 28,
    textTransform: "uppercase",
    color: colors.ink,
  },
  headingSerif: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    textTransform: "none",
  },
  row: {
    gap: 8,
  },
  card: {
    width: 160,
  },
  cardWide: {
    width: 200,
  },
  photo: {
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  faded: {
    opacity: 0.5,
  },
  title: {
    marginTop: 6,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  details: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 3,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  status: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
