import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddToBag } from "@/components/add-to-bag";
import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { FitCheckPanel } from "@/components/fit-check";
import { ListingGrid } from "@/components/listing-grid";
import { MessageButton } from "@/components/message-button";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  deliveryLabel,
  formatPrice,
  getListing,
  getMoreLikeThis,
  getPostagePrices,
  isBusinessSeller,
  type ListingDetail,
  type ListingSummary,
  photoUrl,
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
  const photos = [listing.front_photo_path, listing.back_photo_path].filter((path) => path !== null);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}>
      <BackButton />
      <View style={isWide ? styles.columns : styles.stack}>
        <View style={isWide ? styles.photosWide : styles.photos}>
          {photos.map((path, index) => (
            <Image
              key={path}
              accessibilityLabel={index === 0 ? `Front of ${listing.title}` : `Back of ${listing.title}`}
              source={photoUrl(path)}
              contentFit="cover"
              style={styles.photo}
            />
          ))}
        </View>
        <View style={styles.details}>
          {listing.seller ? <SellerRow seller={listing.seller} /> : null}
          <Text accessibilityRole="header" style={styles.title}>
            {listing.title}
          </Text>
          <View style={styles.priceRow}>
            {listing.price_pence === null ? null : <Text style={styles.price}>{formatPrice(listing.price_pence)}</Text>}
            {listing.status === "sold" ? <Text style={styles.sold}>Sold</Text> : null}
          </View>
          {listing.status === "live" && listing.seller_id !== userId ? (
            <>
              <AddToBag listingId={listing.id} />
              <View style={styles.links}>
                <Pressable accessibilityRole="link" onPress={() => router.push(`/make-offer/${listing.id}`)} style={styles.offerLink}>
                  <Text style={styles.offerLinkText}>Make an offer</Text>
                </Pressable>
                <MessageButton about={{ listingId: listing.id }} label="Message" asLink />
              </View>
            </>
          ) : null}
          <Button label={saved ? "Saved" : "Save"} variant="secondary" onPress={() => toggleSave(listing.id)} />
          {listing.seller_id !== userId ? <FitCheckPanel listingId={listing.id} /> : null}
          {listing.status === "live" && userId ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/create-outfit", params: { listing: listing.id } })}
            >
              <Text style={styles.reportLink}>Create an outfit</Text>
            </Pressable>
          ) : null}
          <FormError message={saveError} />
          {listing.seller_id !== userId ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/report", params: { kind: "listing", id: listing.id, name: listing.title } })}
            >
              <Text style={styles.reportLink}>Report this listing</Text>
            </Pressable>
          ) : null}
          {brandTagLabel(listing.brand_tag) ? <Text style={styles.brandTag}>{brandTagLabel(listing.brand_tag)}</Text> : null}
          <View style={styles.facts}>
            <Fact label="Size" value={listing.size} />
            <Fact label="Brand" value={listing.brand?.name} />
            <Fact label="Condition" value={listing.condition} />
            <Fact label="Colour" value={listing.colours.join(", ")} />
            <Fact label="Fabric" value={listing.fabric} />
          </View>
          {listing.description ? <Text style={styles.text}>{listing.description}</Text> : null}
          {listing.seller && isBusinessSeller(listing.seller) ? (
            <View style={styles.postage}>
              <Text style={styles.sectionTitle}>Returns</Text>
              <Text style={styles.text}>
                {listing.no_change_of_mind_return
                  ? "Sold by a business, but this piece can't be returned for a change of mind, by law. You're still covered if it isn't as described."
                  : "Sold by a business, so you can return it within 14 days of delivery for any reason. You pay the return postage, taken off your refund."}
              </Text>
            </View>
          ) : null}
          <View style={styles.postage}>
            <Text style={styles.sectionTitle}>UK postage</Text>
            {listing.delivery_speeds.map((speed) => (
              <Fact key={speed} label={deliveryLabel(speed)} value={postage[speed] === undefined ? null : formatPrice(postage[speed])} />
            ))}
          </View>
        </View>
      </View>
      {similar.length > 0 ? (
        <View style={styles.similar}>
          <Text style={styles.similarTitle}>More like this</Text>
          <ListingGrid listings={similar} savedIds={savedIds} onToggleSave={toggleSave} />
        </View>
      ) : null}
    </ScrollView>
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
      <Avatar path={seller.avatar_path} name={seller.display_name} size={32} />
      <Text style={styles.sellerName}>{seller.display_name}</Text>
      {seller.is_verified_brand ? <Text style={styles.badge}>Brand</Text> : null}
      {!seller.is_verified_brand && seller.seller_kind === "business" ? <Text style={styles.badge}>Business</Text> : null}
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) {
    return null;
  }
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brandTag: {
    alignSelf: "flex-start",
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  reportLink: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
  links: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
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
    gap: 16,
    paddingHorizontal: 16,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
  },
  columns: {
    flexDirection: "row",
    gap: 32,
  },
  stack: {
    gap: 16,
  },
  photos: {
    gap: 8,
  },
  photosWide: {
    flex: 1,
    gap: 8,
  },
  photo: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    backgroundColor: colors.placeholder,
  },
  details: {
    flex: 1,
    gap: 14,
  },
  seller: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ink,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 22,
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
  facts: {
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
  },
  fact: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  factLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  factValue: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textAlign: "right",
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  postage: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    paddingBottom: 4,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  similar: {
    gap: 12,
    marginTop: 16,
  },
  similarTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    color: colors.ink,
  },
});
