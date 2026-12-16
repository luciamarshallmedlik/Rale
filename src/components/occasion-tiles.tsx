import { Image } from "expo-image";
import { Pressable, ScrollView, type StyleProp, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from "react-native";

import { colors, fonts, WIDE_SCREEN } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import type { Occasion } from "@/lib/occasions";

export const ALL_COVERS = "all";

type OccasionTilesProps = {
  occasions: Occasion[];
  covers: Record<string, string[]>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
};

/** As in the prototype: All and my occasions as photo tiles of pieces they match, then New occasion. */
export function OccasionTiles({ occasions, covers, selectedId, onSelect, onAdd }: OccasionTilesProps) {
  const width = useWindowDimensions().width >= WIDE_SCREEN ? 184 : 128;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, width > 128 && styles.rowWide]}>
      <Tile label="All" named={false} photos={covers[ALL_COVERS] ?? []} width={width} selected={selectedId === null} onPress={() => onSelect(null)} />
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
      <Pressable accessibilityRole="button" onPress={onAdd} style={[styles.add, { width }]}>
        <Text style={styles.label}>+ New occasion</Text>
      </Pressable>
    </ScrollView>
  );
}

/** `named`: whether the name shows under the photos. All has none, since the page heading already says All. */
type TileProps = { label: string; named?: boolean; photos: string[]; width: number; selected: boolean; onPress: () => void };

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

function Tile({ label, named = true, photos, width, selected, onPress }: TileProps) {
  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
      >
        <Collage photos={photos} style={selected && styles.selected} />
        {named ? (
          <Text style={styles.name} numberOfLines={1}>
            {label}
          </Text>
        ) : null}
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
    aspectRatio: 4 / 3,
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
  name: {
    marginTop: 7,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  add: {
    aspectRatio: 4 / 3,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.ink,
    borderRadius: 12,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
});
