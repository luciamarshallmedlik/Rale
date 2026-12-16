import { Image } from "expo-image";
import { router } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { Grid } from "@/components/grid";
import { EXAMPLE_LISTINGS } from "@/constants/examples";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";

const STATUS_LABELS: Record<string, string> = {
  live: "For sale",
  unavailable: "Unavailable",
  sold: "Sold",
};

const WIDE_COLUMNS = 6;
const PAGE_PADDING = 16;
const PHONE_TILE_SHARE = 0.42;

type Props = { listings: ListingSummary[]; views: Map<string, number>; isWide: boolean; onListFirst: () => void };

/**
 * S6 and S8: the prototype's "Listed for sale" grid, with view counts. Tapping a piece edits it; a sold piece opens its listing page.
 * Before I've listed anything, it shows faded examples and how to list my first piece.
 */
export function MyListings({ listings, views, isWide, onListFirst }: Props) {
  const tileWidth = (useWindowDimensions().width - PAGE_PADDING * 2) * PHONE_TILE_SHARE;
  const tileStyle = isWide ? undefined : { width: tileWidth };
  const tiles =
    listings.length === 0
      ? EXAMPLE_LISTINGS.slice(0, isWide ? WIDE_COLUMNS : undefined).map((example) => (
          <View key={example.title} style={[tileStyle, { opacity: EXAMPLE_OPACITY }]}>
            <View style={styles.photo}>
              {example.photo ? <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
              <ExampleTag />
            </View>
            <Text numberOfLines={1} style={styles.title}>
              {example.title}
            </Text>
            <View style={styles.details}>
              <Text style={styles.price}>{example.price}</Text>
              <Text style={styles.status}>{example.views} views</Text>
            </View>
          </View>
        ))
      : listings.map((listing) => {
          const viewCount = views.get(listing.id) ?? 0;
          const viewText = `${viewCount} ${viewCount === 1 ? "view" : "views"}`;
          const status = listing.removed_at ? "Removed by RALE" : (STATUS_LABELS[listing.status] ?? "");
          const price = listing.price_pence === null ? "" : formatPrice(listing.price_pence);
          const isLive = listing.status === "live" && !listing.removed_at;
          return (
            <Pressable
              key={listing.id}
              accessibilityRole="link"
              accessibilityLabel={`${listing.title}, ${price}, ${status}${isLive ? `, ${viewText}` : ""}`}
              onPress={() => router.push(listing.status === "sold" ? `/listing/${listing.id}` : `/edit-listing/${listing.id}`)}
              style={tileStyle}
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
                <Text style={styles.status}>{isLive ? viewText : status}</Text>
              </View>
            </Pressable>
          );
        });

  return (
    <View style={[styles.section, isWide && styles.sectionWide]}>
      <Text accessibilityRole="header" style={[styles.heading, isWide && styles.headingWide]}>
        Listed for <Text style={[styles.headingSerif, isWide && styles.headingSerifWide]}>sale</Text>
      </Text>
      {isWide ? (
        <Grid columns={WIDE_COLUMNS} gap={14} rowGap={24}>
          {tiles}
        </Grid>
      ) : (
        // As in the prototype's phone Sell page: one row that scrolls sideways, running to the screen edges.
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowPhone} contentContainerStyle={styles.rowContent}>
          {tiles}
        </ScrollView>
      )}
      {/* The phone app has the Sell button in the tab bar for this, so only the web shows it here. */}
      {listings.length === 0 && Platform.OS === "web" ? (
        <Pressable accessibilityRole="button" onPress={onListFirst} style={styles.action}>
          <Text style={styles.actionText}>List your first piece</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14, marginTop: 16 },
  sectionWide: { gap: 16, marginTop: 48 },
  heading: { fontFamily: fonts.body, fontSize: 20, lineHeight: 26, textTransform: "uppercase", color: colors.ink },
  headingWide: { fontSize: 22, lineHeight: 28 },
  headingSerif: { fontFamily: fonts.serifItalic, fontSize: 25, textTransform: "none" },
  headingSerifWide: { fontSize: 28 },
  rowPhone: { marginHorizontal: -PAGE_PADDING },
  rowContent: { gap: 8, paddingHorizontal: PAGE_PADDING },
  photo: { aspectRatio: 3 / 4, borderRadius: radius.photo, overflow: "hidden", backgroundColor: colors.placeholder },
  faded: { opacity: 0.5 },
  title: { marginTop: 6, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  details: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 },
  price: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  status: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  action: {
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  actionText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
});
