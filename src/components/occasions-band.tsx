import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { SectionHeading } from "@/components/section-heading";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import type { Occasion } from "@/lib/occasions";

type OccasionsBandProps = {
  occasions: Occasion[];
  covers: Record<string, string[]>;
  onSelect: (occasionId: string) => void;
};

/** The prototype's Your occasions band: each occasion as a collage of pieces it matches. */
export function OccasionsBand({ occasions, covers, onSelect }: OccasionsBandProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
    <View style={[styles.band, isWide ? styles.bandWide : styles.bandPhone]}>
      <SectionHeading plain="Your" italic="occasions" />
      {occasions.length === 0 ? (
        <Text style={styles.bandText}>Make an occasion, like Work or a wedding, with New occasion below and it appears here.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
          {occasions.map((occasion) => (
            <OccasionTile key={occasion.id} occasion={occasion} photos={covers[occasion.id] ?? []} onPress={() => onSelect(occasion.id)} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function OccasionTile({ occasion, photos, onPress }: { occasion: Occasion; photos: string[]; onPress: () => void }) {
  const [main, ...side] = photos;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Shop ${occasion.name}`} onPress={onPress} style={styles.tile}>
      <View style={styles.collage}>
        <View style={styles.collageMain}>{main ? <Image source={photoUrl(main)} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}</View>
        <View style={styles.collageSide}>
          {[0, 1].map((index) => (
            <View key={index} style={styles.collageSmall}>
              {side[index] ? <Image source={photoUrl(side[index])} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
            </View>
          ))}
        </View>
      </View>
      <Text style={styles.tileName} numberOfLines={2}>
        {occasion.name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: {
    gap: 14,
    paddingVertical: 24,
    backgroundColor: colors.sage,
  },
  bandPhone: {
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  bandWide: {
    paddingHorizontal: 28,
    borderRadius: 24,
  },
  bandText: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  tiles: {
    gap: 12,
  },
  tile: {
    width: 200,
    gap: 8,
  },
  collage: {
    flexDirection: "row",
    gap: 3,
    aspectRatio: 4 / 3,
    borderRadius: radius.input,
    overflow: "hidden",
  },
  collageMain: {
    flex: 2,
    backgroundColor: colors.placeholder,
  },
  collageSide: {
    flex: 1,
    gap: 3,
  },
  collageSmall: {
    flex: 1,
    backgroundColor: colors.placeholder,
  },
  tileName: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
});
