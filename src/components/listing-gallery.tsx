import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";

type Photo = { path: string; side: "Front" | "Back" };
type ListingGalleryProps = { listingId: string; title: string; photos: Photo[]; canCreateOutfit: boolean; wide: boolean };

/** As in the prototype: the big photo, with Create an outfit and a thumbnail per photo beside it (below it on phones). */
export function ListingGallery({ listingId, title, photos, canCreateOutfit, wide }: ListingGalleryProps) {
  const [shown, setShown] = useState(0);
  const main = photos[shown] ?? photos[0];
  const thumbWidth = wide ? 84 : 64;

  const thumbs = (
    <View style={wide ? styles.thumbColumn : styles.thumbRow}>
      {canCreateOutfit ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Create an outfit"
          onPress={() => router.push({ pathname: "/create-outfit", params: { listing: listingId } })}
          style={[styles.thumb, styles.outfit, { width: thumbWidth }]}
        >
          <Text style={[styles.outfitLabel, !wide && styles.outfitLabelSmall]}>{"Create\nan outfit"}</Text>
        </Pressable>
      ) : null}
      {photos.map((photo, index) => (
        <Pressable
          key={photo.path}
          accessibilityRole="button"
          accessibilityLabel={`Show ${photo.side.toLowerCase()}`}
          accessibilityState={{ selected: index === shown }}
          onPress={() => setShown(index)}
          style={[styles.thumb, styles.photoThumb, index === shown && styles.thumbShown, { width: thumbWidth }]}
        >
          <Image source={photoUrl(photo.path)} contentFit="cover" style={StyleSheet.absoluteFill} />
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={wide ? styles.wide : styles.phone}>
      {wide ? thumbs : null}
      <View style={[styles.main, wide && styles.mainWide]}>
        {main ? (
          <Image accessibilityLabel={`${main.side} of ${title}`} source={photoUrl(main.path)} contentFit="cover" style={StyleSheet.absoluteFill} />
        ) : null}
      </View>
      {wide ? null : thumbs}
    </View>
  );
}

const styles = StyleSheet.create({
  wide: {
    flexDirection: "row",
    gap: 12,
  },
  phone: {
    gap: 8,
  },
  thumbColumn: {
    gap: 10,
  },
  thumbRow: {
    flexDirection: "row",
    gap: 8,
  },
  thumb: {
    aspectRatio: 4 / 5,
    borderRadius: 10,
    overflow: "hidden",
  },
  outfit: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: colors.ink,
  },
  outfitLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 16,
    textAlign: "center",
    color: colors.background,
  },
  outfitLabelSmall: {
    fontSize: 11,
    lineHeight: 13,
  },
  photoThumb: {
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: colors.placeholder,
  },
  thumbShown: {
    borderColor: colors.ink,
  },
  main: {
    aspectRatio: 4 / 5,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  mainWide: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
  },
});
