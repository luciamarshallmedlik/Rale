import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { SaveButton } from "@/components/save-button";
import { colors, fonts, radius, WIDE_PAGE_MARGIN, WIDE_PAGE_MAX_WIDTH, WIDE_SCREEN } from "@/constants/theme";
import { fastestDelivery, formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";

export type ListingFeedback = "more" | "less";

type ListingGridProps = {
  listings: ListingSummary[];
  savedIds: Set<string>;
  onToggleSave: (listingId: string) => void;
  /** Inside an occasion: told when I open a piece, and shows More like this / Not for this under each one. */
  onOpen?: (listingId: string) => void;
  onFeedback?: (listingId: string, feedback: ListingFeedback) => void;
};

// On wide screens tiles stay about this wide, as in the prototype, rather than stretching.
const WIDE_TILE_WIDTH = 210;
const SIDEBAR_WIDTH = 120;
const PAGE_MARGINS = 2 * WIDE_PAGE_MARGIN;

function columnsFor(windowWidth: number): number {
  if (windowWidth < WIDE_SCREEN) {
    return 2;
  }
  const pageWidth = Math.min(windowWidth - SIDEBAR_WIDTH, WIDE_PAGE_MAX_WIDTH) - PAGE_MARGINS;
  return Math.min(6, Math.max(3, Math.floor(pageWidth / WIDE_TILE_WIDTH)));
}

/** Photo tiles with price, size and delivery speed: two across on phones, three to six on wide screens. */
export function ListingGrid({ listings, savedIds, onToggleSave, onOpen, onFeedback }: ListingGridProps) {
  const columns = columnsFor(useWindowDimensions().width);

  return (
    <View style={[styles.grid, columns > 2 && styles.gridWide]}>
      {listings.map((listing) => (
        <View key={listing.id} style={[styles.tile, columns > 2 && styles.tileWide, { width: `${100 / columns}%` }]}>
          <ListingTile
            listing={listing}
            saved={savedIds.has(listing.id)}
            onToggleSave={() => onToggleSave(listing.id)}
            onOpen={onOpen && (() => onOpen(listing.id))}
          />
          {onFeedback ? <FeedbackButtons title={listing.title} onFeedback={(feedback) => onFeedback(listing.id, feedback)} /> : null}
        </View>
      ))}
    </View>
  );
}

type ListingTileProps = { listing: ListingSummary; saved: boolean; onToggleSave: () => void; onOpen?: () => void };

/** One piece: photo, title, price, size and delivery speed, with a save button. */
export function ListingTile({ listing, saved, onToggleSave, onOpen }: ListingTileProps) {
  return (
    <View style={styles.tileBody}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${listing.title}, ${listing.price_pence === null ? "" : formatPrice(listing.price_pence)}`}
        onPress={() => {
          onOpen?.();
          router.push(`/listing/${listing.id}`);
        }}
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

type FeedbackButtonsProps = { title: string; onFeedback: (feedback: ListingFeedback) => void };

function FeedbackButtons({ title, onFeedback }: FeedbackButtonsProps) {
  return (
    <View style={styles.feedback}>
      <Pressable accessibilityRole="button" accessibilityLabel={`More like ${title}`} onPress={() => onFeedback("more")} style={styles.feedbackButton}>
        <Text style={styles.feedbackLabel}>More like this</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title} is not for this`} onPress={() => onFeedback("less")} style={styles.feedbackButton}>
        <Text style={styles.feedbackLabel}>Not for this</Text>
      </Pressable>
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
  gridWide: {
    rowGap: 28,
    marginHorizontal: -7,
  },
  tile: {
    paddingHorizontal: 4,
  },
  tileWide: {
    paddingHorizontal: 7,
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
  feedback: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  feedbackButton: {
    minHeight: 30,
    justifyContent: "center",
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  feedbackLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
});
