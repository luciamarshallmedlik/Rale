import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { SectionHeading } from "@/components/section-heading";
import { colors, fonts } from "@/constants/theme";
import { formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";

/** Similar pieces under a listing: six across on wide screens, a sideways row on phones, each with name and price. */
export function MoreLikeThis({ listings, wide }: { listings: ListingSummary[]; wide: boolean }) {
  const tiles = listings.map((listing) => (
    <Pressable
      key={listing.id}
      accessibilityRole="link"
      accessibilityLabel={listing.title}
      onPress={() => router.push(`/listing/${listing.id}`)}
      style={wide ? styles.tileWide : styles.tilePhone}
    >
      <View style={styles.photo}>
        {listing.front_photo_path ? <Image source={photoUrl(listing.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
      </View>
      <View style={styles.caption}>
        <Text style={styles.name} numberOfLines={1}>
          {listing.title}
        </Text>
        {listing.price_pence === null ? null : <Text style={styles.price}>{formatPrice(listing.price_pence)}</Text>}
      </View>
    </Pressable>
  ));

  return (
    <View style={styles.section}>
      <SectionHeading plain="More" italic="like this" />
      {wide ? (
        <View style={styles.grid}>{tiles}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {tiles}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 14,
    marginTop: 40,
  },
  grid: {
    flexDirection: "row",
    gap: 14,
  },
  row: {
    gap: 10,
  },
  tileWide: {
    flex: 1,
    maxWidth: "15.5%",
  },
  tilePhone: {
    width: 140,
  },
  photo: {
    aspectRatio: 3 / 4,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  caption: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 6,
  },
  name: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
});
