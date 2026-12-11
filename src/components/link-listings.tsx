import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice, type ListingSummary, photoUrl } from "@/lib/listings";
import { getSavedListings } from "@/lib/saved";
import { getMyListings } from "@/lib/seller";

type LinkListingsProps = {
  userId: string;
  selected: string[];
  onChange: (listingIds: string[]) => void;
  max?: number;
};

/** P1: pick pieces to link to a post, from my own listings and the ones I've saved. */
export function LinkListings({ userId, selected, onChange, max = 20 }: LinkListingsProps) {
  const [listings, setListings] = useState<ListingSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    Promise.all([getMyListings(userId), getSavedListings(userId)]).then(([mine, saved]) => {
      if (!current) {
        return;
      }
      if (!mine.ok || !saved.ok) {
        setError(!mine.ok ? mine.message : !saved.ok ? saved.message : null);
        setListings([]);
        return;
      }
      const linkable = [...mine.value, ...saved.value].filter((listing) => listing.status === "live" || listing.status === "sold");
      setListings(linkable.filter((listing, index) => linkable.findIndex((other) => other.id === listing.id) === index));
    });
    return () => {
      current = false;
    };
  }, [userId]);

  function toggle(listingId: string) {
    if (selected.includes(listingId)) {
      onChange(selected.filter((id) => id !== listingId));
    } else if (selected.length < max) {
      onChange([...selected, listingId]);
    }
  }

  if (error) {
    return <FormError message={error} />;
  }
  if (listings?.length === 0) {
    return <Text style={styles.empty}>Save pieces from the shop, or list your own, to link them here.</Text>;
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {listings?.map((listing) => {
        const chosen = selected.includes(listing.id);
        return (
          <Pressable
            key={listing.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={`Link ${listing.title}`}
            onPress={() => toggle(listing.id)}
            style={styles.tile}
          >
            <View style={[styles.photo, chosen && styles.chosen]}>
              {listing.front_photo_path ? <Image source={photoUrl(listing.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
            </View>
            <Text style={styles.title} numberOfLines={1}>
              {listing.title}
            </Text>
            <Text style={styles.price}>{listing.status === "sold" ? "Sold" : listing.price_pence === null ? "" : formatPrice(listing.price_pence)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 10,
  },
  tile: {
    width: 96,
  },
  photo: {
    width: 96,
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
    borderWidth: 2,
    borderColor: "transparent",
  },
  chosen: {
    borderColor: colors.cobalt,
  },
  title: {
    marginTop: 4,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
});
