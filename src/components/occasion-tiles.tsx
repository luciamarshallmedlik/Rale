import { Image } from "expo-image";
import { Pressable, ScrollView, type StyleProp, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import type { Occasion } from "@/lib/occasions";

export const ALL_COVERS = "all";
const TILE_RATIO = 4 / 3;

type OccasionTilesProps = {
  occasions: Occasion[];
  covers: Record<string, string[]>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
  /** On Shop, each occasion has an arrow that opens it in my wardrobe. */
  onOpen?: (id: string) => void;
};

/** All and my occasions as photo tiles of pieces they match, each with its name underneath, then New occasion. */
export function OccasionTiles({ occasions, covers, selectedId, onSelect, onAdd, onOpen }: OccasionTilesProps) {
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
          onOpen={onOpen ? () => onOpen(occasion.id) : undefined}
        />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="New occasion" onPress={onAdd} style={[styles.add, { width }]}>
        <View style={styles.plus}>
          <Icon name="plus" size={18} color={colors.ink} />
        </View>
        <Text style={styles.label}>New occasion</Text>
      </Pressable>
    </ScrollView>
  );
}

type TileProps = { label: string; photos: string[]; width: number; selected: boolean; onPress: () => void; onOpen?: () => void };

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

function Tile({ label, photos, width, selected, onPress, onOpen }: TileProps) {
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
      {onOpen ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${label} in your wardrobe`} onPress={onOpen} style={styles.open}>
          <Icon name="arrowUpRight" size={14} color={colors.ink} />
        </Pressable>
      ) : null}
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
  // A white card like the rest of the app, with a round olive add button.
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
    backgroundColor: colors.highlight,
  },
  // The occasion's name under its tile, as in the prototype. Long names end in "…" a little short of the tile's edge.
  name: {
    paddingRight: 4,
    marginTop: 7,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  open: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: "rgba(245,242,236,0.95)",
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
});
