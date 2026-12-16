import { Image } from "expo-image";
import { Pressable, ScrollView, type StyleProp, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import type { Occasion } from "@/lib/occasions";

export const ALL_COVERS = "all";
// 4:3, made 10% taller.
const TILE_RATIO = 4 / 3 / 1.1;

type OccasionTilesProps = {
  occasions: Occasion[];
  covers: Record<string, string[]>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
};

/** All and my occasions as photo tiles of pieces they match, each with its name underneath, then New occasion. */
export function OccasionTiles({ occasions, covers, selectedId, onSelect, onAdd }: OccasionTilesProps) {
  const width = useWindowDimensions().width >= WIDE_SCREEN ? 184 : 128;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, width > 128 && styles.rowWide]}>
      <Tile label="All" photos={covers[ALL_COVERS] ?? []} width={width} selected={selectedId === null} onPress={() => onSelect(null)} />
      {occasions.map((occasion) => (
        <Tile
          key={occasion.id}
          label={occasion.name}
          photos={covers[occasion.id] ?? []}
          width={width}
          selected={selectedId === occasion.id}
          onPress={() => onSelect(selectedId === occasion.id ? null : occasion.id)}
        />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="New occasion" onPress={onAdd} style={[styles.add, { width }]}>
        <View style={styles.plus}>
          <Icon name="plus" size={18} color={colors.surface} />
        </View>
        <Text style={styles.label}>New occasion</Text>
      </Pressable>
    </ScrollView>
  );
}

type TileProps = { label: string; photos: string[]; width: number; selected: boolean; onPress: () => void };

/** Three photos of pieces an occasion matches: a big one and two small, as in the prototype. */
export function Collage({ photos, style }: { photos: string[]; style?: StyleProp<ViewStyle> }) {
  const [main, second = main, third = main] = photos;
  return (
    <View style={[styles.collage, style]}>
      {main ? (
        <>
          <Image source={photoUrl(main)} contentFit="cover" style={styles.main} />
          <View style={styles.side}>
            <Image source={photoUrl(second)} contentFit="cover" style={styles.small} />
            <Image source={photoUrl(third)} contentFit="cover" style={styles.small} />
          </View>
        </>
      ) : null}
    </View>
  );
}

function Tile({ label, photos, width, selected, onPress }: TileProps) {
  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
      >
        <Collage photos={photos} style={selected && styles.selected} />
        <Text style={styles.name} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "flex-start",
    gap: 10,
    paddingTop: 4,
    paddingBottom: 6,
  },
  rowWide: {
    gap: 14,
  },
  collage: {
    flexDirection: "row",
    gap: 2,
    aspectRatio: TILE_RATIO,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  selected: {
    borderWidth: 3,
    borderColor: colors.highlight,
  },
  main: {
    flex: 3,
  },
  side: {
    flex: 2,
    gap: 2,
  },
  small: {
    flex: 1,
  },
  // A white card like the rest of the app, with the round black add button used elsewhere.
  add: {
    aspectRatio: TILE_RATIO,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  plus: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  // The occasion's name, always showing under its tile, in the serif italic the page title used.
  // Long names end in "…" about a letter short of the tile's right edge.
  name: {
    ...italicRoom,
    marginRight: 0,
    paddingRight: 4,
    marginTop: 6,
    fontFamily: fonts.serifItalic,
    fontSize: 18,
    lineHeight: 22,
    color: colors.ink,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
});
