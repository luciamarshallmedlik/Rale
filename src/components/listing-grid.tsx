import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { SaveButton } from "@/components/save-button";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { fastestDelivery, formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";

type ListingGridProps = {
  listings: ListingSummary[];
  savedIds: Set<string>;
  onToggleSave: (listingId: string) => void;
};

/** Photo tiles with price, size and delivery speed: two across on phones, four on wide screens. */
export function ListingGrid({ listings, savedIds, onToggleSave }: ListingGridProps) {
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 2;

  return (
    <View style={styles.grid}>
      {listings.map((listing) => (
        <View key={listing.id} style={[styles.tile, { width: `${100 / columns}%` }]}>
          <ListingTile listing={listing} saved={savedIds.has(listing.id)} onToggleSave={() => onToggleSave(listing.id)} />
        </View>
      ))}
    </View>
  );
}

type ListingTileProps = { listing: ListingSummary; saved: boolean; onToggleSave: () => void };

/** One piece: photo, title, price, size and delivery speed, with a save button. */
export function ListingTile({ listing, saved, onToggleSave }: ListingTileProps) {
  return (
    <View style={styles.tileBody}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${listing.title}, ${listing.price_pence === null ? "" : formatPrice(listing.price_pence)}`}
        onPress={() => router.push(`/listing/${listing.id}`)}
      >
        <View style={styles.photo}>
          {listing.front_photo_path ? (
            <Image source={photoUrl(listing.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
          ) : null}
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {listing.title}
          </Text>
          {listing.price_pence === null ? null : <Text style={styles.price}>{formatPrice(listing.price_pence)}</Text>}
        </View>
        <Text style={styles.meta}>{tileDetails(listing)}</Text>
      </Pressable>
      <SaveButton title={listing.title} saved={saved} onPress={onToggleSave} />
    </View>
  );
}

function tileDetails(listing: ListingSummary): string {
  if (listing.status === "sold") {
    return "Sold";
  }
  return [listing.size && `Size ${listing.size}`, fastestDelivery(listing.delivery_speeds)].filter(Boolean).join(" · ");
}

const styles = StyleSheet.create({
  // Each tile carries half the gap on each side; the grid pulls itself out by the same amount.
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 18,
    marginHorizontal: -4,
  },
  tile: {
    paddingHorizontal: 4,
  },
  tileBody: {
    position: "relative",
  },
  photo: {
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 6,
  },
  title: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.muted,
  },
});
