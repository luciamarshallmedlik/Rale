import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddToBag } from "@/components/add-to-bag";
import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { PageHeader } from "@/components/page-header";
import { FitCheckPanel } from "@/components/fit-check";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { ListingFacts } from "@/components/listing-facts";
import { ListingGallery } from "@/components/listing-gallery";
import { MessageButton } from "@/components/message-button";
import { MoreLikeThis } from "@/components/more-like-this";
import { colors, fonts, radius, WIDE_PAGE_MARGIN, WIDE_SCREEN } from "@/constants/theme";
import {
  deliveryLabel,
  fastestDelivery,
  formatPrice,
  getListing,
  getMoreLikeThis,
  getPostagePrices,
  isBusinessSeller,
  type ListingDetail,
  type ListingSummary,
  type PostagePrices,
} from "@/lib/listings";
import { useSavedIds } from "@/lib/saved";
import { brandTagLabel, recordListingView } from "@/lib/seller";
import { useSession } from "@/lib/session";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; listing: ListingDetail | null; postage: PostagePrices; similar: ListingSummary[] };

// Remembers which listing it was loaded for, so opening another piece shows loading rather than the last one.
type LoadedFor = { id: string; state: LoadState };

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loaded, setLoaded] = useState<LoadedFor | null>(null);
  const { savedIds, toggleSave, error: saveError } = useSavedIds();
  const userId = useSession().session?.user.id;
  const insets = useSafeAreaInsets();
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;

  useEffect(() => {
    let current = true;
    loadListingPage(id).then((state) => {
      if (current) {
        setLoaded({ id, state });
      }
    });
    recordListingView(id);
    return () => {
      current = false;
    };
  }, [id]);

  const state: LoadState = loaded?.id === id ? loaded.state : { status: "loading" };
  if (state.status === "loading") {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  if (state.status === "error" || !state.listing) {
    return (
      <View style={[styles.centred, { paddingTop: insets.top }]}>
        {state.status === "error" ? (
          <FormError message={state.message} />
        ) : (
          <Text style={styles.text}>This piece isn&apos;t available any more.</Text>
        )}
        <BackButton />
      </View>
    );
  }

  const { listing, postage, similar } = state;
  const saved = savedIds.has(listing.id);
  const isBuyer = listing.seller_id !== userId;
  const canBuy = listing.status === "live" && isBuyer;
  const photos = [
    listing.front_photo_path ? { path: listing.front_photo_path, side: "Front" as const } : null,
    listing.back_photo_path ? { path: listing.back_photo_path, side: "Back" as const } : null,
  ].filter((photo) => photo !== null);
  const fastest = fastestDelivery(listing.delivery_speeds);
  const sellerFirstName = listing.seller?.display_name.split(" ")[0];

  return (
    <View style={styles.screen}>
      <PageHeader showBack />
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, isWide && styles.contentWide, { paddingTop: isWide ? 24 : 8 }]}>
      <Text style={styles.breadcrumb}>
        <Text accessibilityRole="link" onPress={() => router.push("/shop")}>
          Shop
        </Text>
        {listing.category ? ` / ${listing.category}` : ""} / {listing.title}
      </Text>
      <View style={isWide ? styles.columns : styles.stack}>
        <View style={isWide ? styles.galleryWide : undefined}>
          <ListingGallery
            listingId={listing.id}
            title={listing.title}
            photos={photos}
            canCreateOutfit={listing.status === "live" && userId !== undefined}
            wide={isWide}
          />
        </View>
        <View style={[styles.details, isWide && styles.detailsWide]}>
          <View>
            {listing.seller ? <SellerRow seller={listing.seller} /> : null}
            <Text accessibilityRole="header" style={styles.title}>
              {listing.title}
            </Text>
            <View style={styles.priceRow}>
              {listing.price_pence === null ? null : <Text style={styles.price}>{formatPrice(listing.price_pence)}</Text>}
              {listing.status === "sold" ? <Text style={styles.sold}>Sold</Text> : null}
            </View>
            <View style={[styles.delivery, fastest ? styles.deliveryFast : null]}>
              <Icon name="truck" size={15} color={colors.ink} />
              <Text style={styles.deliveryText}>{fastest ?? "Standard delivery"}</Text>
            </View>
          </View>
          <View style={styles.buyRow}>
            {canBuy ? (
              <View style={styles.bag}>
                <AddToBag listingId={listing.id} />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={saved ? "Saved" : "Save"}
              accessibilityState={{ selected: saved }}
              onPress={() => toggleSave(listing.id)}
              style={styles.save}
            >
              <Icon name="bookmark" size={22} color={colors.ink} filled={saved} />
            </Pressable>
          </View>
          <FormError message={saveError} />
          {isBuyer ? <FitCheckPanel listingId={listing.id} /> : null}
          {canBuy ? (
            <View style={styles.links}>
              <Pressable accessibilityRole="link" onPress={() => router.push(`/make-offer/${listing.id}`)} style={styles.offerLink}>
                <Text style={styles.offerLinkText}>Make an offer</Text>
              </Pressable>
              <MessageButton about={{ listingId: listing.id }} label={sellerFirstName ? `Message ${sellerFirstName}` : "Message"} asLink />
            </View>
          ) : null}
          <ListingFacts listing={listing} />
          {listing.description ? <Text style={styles.text}>{listing.description}</Text> : null}
          <View style={styles.pills}>
            {listing.delivery_speeds.map((speed) =>
              postage[speed] === undefined ? null : (
                <View key={speed} style={styles.pill}>
                  <Text style={styles.pillText}>{speed === "standard" ? "Standard Shipping" : deliveryLabel(speed)}</Text>
                  <Text style={styles.pillText}>{formatPrice(postage[speed])}</Text>
                </View>
              ),
            )}
            {brandTagLabel(listing.brand_tag) ? (
              <View style={styles.pill}>
                <Text style={styles.pillText}>{brandTagLabel(listing.brand_tag)}</Text>
              </View>
            ) : null}
          </View>
          {listing.seller && isBusinessSeller(listing.seller) ? (
            <Text style={styles.note}>
              {listing.no_change_of_mind_return
                ? "Sold by a business, but this piece can't be returned for a change of mind, by law. You're still covered if it isn't as described."
                : "Sold by a business, so you can return it within 14 days of delivery for any reason. You pay the return postage, taken off your refund."}
            </Text>
          ) : null}
          {isBuyer ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/report", params: { kind: "listing", id: listing.id, name: listing.title } })}
            >
              <Text style={styles.reportLink}>Report this listing</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {similar.length > 0 ? <MoreLikeThis listings={similar} wide={isWide} /> : null}
      </ScrollView>
    </View>
  );
}

async function loadListingPage(id: string): Promise<LoadState> {
  const [listing, postage] = await Promise.all([getListing(id), getPostagePrices()]);
  if (!listing.ok) {
    return { status: "error", message: listing.message };
  }
  if (!postage.ok) {
    return { status: "error", message: postage.message };
  }
  if (!listing.value) {
    return { status: "loaded", listing: null, postage: postage.value, similar: [] };
  }
  // "More like this" is extra: if it fails the piece itself still shows.
  const similar = await getMoreLikeThis(listing.value);
  return { status: "loaded", listing: listing.value, postage: postage.value, similar: similar.ok ? similar.value : [] };
}

function SellerRow({ seller }: { seller: NonNullable<ListingDetail["seller"]> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Sold by ${seller.display_name}`}
      onPress={() => router.push(`/profile/${seller.username}`)}
      style={styles.seller}
    >
      <Avatar path={seller.avatar_path} name={seller.display_name} size={28} />
      <Text style={styles.sellerName}>{seller.display_name}</Text>
      {seller.is_verified_brand ? <Text style={styles.badge}>Brand</Text> : null}
      {!seller.is_verified_brand && seller.seller_kind === "business" ? <Text style={styles.badge}>Business</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centred: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 96,
    width: "100%",
    maxWidth: 1360,
    alignSelf: "center",
  },
  contentWide: {
    paddingHorizontal: WIDE_PAGE_MARGIN,
  },
  breadcrumb: {
    paddingBottom: 18,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  columns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 48,
  },
  stack: {
    gap: 18,
  },
  galleryWide: {
    flex: 1.25,
    minWidth: 0,
  },
  details: {
    gap: 18,
  },
  detailsWide: {
    flex: 1,
    minWidth: 0,
  },
  seller: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
  },
  sellerName: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  title: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 24,
    lineHeight: 28,
    textTransform: "uppercase",
    color: colors.ink,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 24,
    color: colors.ink,
  },
  sold: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.background,
    backgroundColor: colors.ink,
  },
  delivery: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
  },
  deliveryFast: {
    backgroundColor: colors.highlight,
  },
  deliveryText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  buyRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  bag: {
    flex: 1,
  },
  save: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: "auto",
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 27,
  },
  links: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
    marginTop: -6,
  },
  offerLink: {
    minHeight: 32,
    justifyContent: "center",
  },
  offerLinkText: {
    fontFamily: fonts.body,
    fontSize: 13,
    textDecorationLine: "underline",
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pill: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
  },
  pillText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  reportLink: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
});
