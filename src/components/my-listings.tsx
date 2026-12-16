import { Image } from "expo-image";
import { router } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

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

type Props = { listings: ListingSummary[]; views: Map<string, number>; isWide: boolean; onListFirst: () => void };

/**
 * S6 and S8: the prototype's "Listed for sale" grid, with view counts. Tapping a piece edits it; a sold piece opens its listing page.
 * Before I've listed anything, it shows faded examples and how to list my first piece.
 */
export function MyListings({ listings, views, isWide, onListFirst }: Props) {
  const columns = isWide ? 6 : 3;
  return (
    <View style={[styles.section, isWide && styles.sectionWide]}>
      <Text accessibilityRole="header" style={styles.heading}>
        Listed for <Text style={styles.headingSerif}>sale</Text>
      </Text>
      {listings.length === 0 ? (
        <>
          <Grid columns={columns} gap={14} rowGap={24}>
            {EXAMPLE_LISTINGS.slice(0, columns).map((example) => (
              <View key={example.title} style={{ opacity: EXAMPLE_OPACITY }}>
                <View style={styles.photo}>
                  <Image source={example.photo} contentFit="cover" style={StyleSheet.absoluteFill} />
                  <ExampleTag />
                </View>
                <Text numberOfLines={1} style={styles.title}>
                  {example.title}
                </Text>
                <Text style={styles.price}>{example.price}</Text>
              </View>
            ))}
          </Grid>
          {/* The phone app has the Sell button in the tab bar for this, so only the web shows it here. */}
          {Platform.OS === "web" ? (
            <Pressable accessibilityRole="button" onPress={onListFirst} style={styles.action}>
              <Text style={styles.actionText}>List your first piece</Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <Grid columns={columns} gap={14} rowGap={24}>
          {listings.map((listing) => {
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
          })}
        </Grid>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16, marginTop: 32 },
  sectionWide: { marginTop: 48 },
  heading: { fontFamily: fonts.body, fontSize: 22, lineHeight: 28, textTransform: "uppercase", color: colors.ink },
  headingSerif: { fontFamily: fonts.serifItalic, fontSize: 28, textTransform: "none" },
  photo: { aspectRatio: 3 / 4, borderRadius: radius.photo, overflow: "hidden", backgroundColor: colors.placeholder },
  faded: { opacity: 0.5 },
  title: { marginTop: 8, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  details: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 3 },
  price: { marginTop: 3, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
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
