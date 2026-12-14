import { Image } from "expo-image";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import type { Occasion } from "@/lib/occasions";

export const ALL_COVERS = "all";

type OccasionTilesProps = {
  occasions: Occasion[];
  covers: Record<string, string[]>;
  selectedId: string | null;
  editing: boolean;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
  onToggleEdit: () => void;
  onRename: (occasion: Occasion) => void;
  onRemove: (occasion: Occasion) => void;
};

/** As in the prototype: All and my occasions as photo tiles of pieces they match, then New occasion. While editing, tapping a tile renames it and the cross removes it. */
export function OccasionTiles({ occasions, covers, selectedId, editing, onSelect, onAdd, onToggleEdit, onRename, onRemove }: OccasionTilesProps) {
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
          onPress={() => (editing ? onRename(occasion) : onSelect(selectedId === occasion.id ? null : occasion.id))}
          onRemove={editing ? () => onRemove(occasion) : undefined}
        />
      ))}
      {editing ? null : (
        <Pressable accessibilityRole="button" onPress={onAdd} style={[styles.add, { width }]}>
          <Text style={styles.label}>+ New occasion</Text>
        </Pressable>
      )}
      {occasions.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={onToggleEdit} style={styles.edit}>
          <Text style={styles.editLabel}>{editing ? "Done" : "Edit occasions"}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

type TileProps = { label: string; photos: string[]; width: number; selected: boolean; onPress: () => void; onRemove?: () => void };

function Tile({ label, photos, width, selected, onPress, onRemove }: TileProps) {
  const [main, second = main, third = main] = photos;
  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        accessibilityHint={onRemove ? "Renames this occasion" : undefined}
        onPress={onPress}
      >
        <View style={[styles.collage, selected && styles.selected]}>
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
        <Text style={styles.name} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} onPress={onRemove} style={styles.remove}>
          <Icon name="close" size={12} color={colors.ink} />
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
  remove: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.photoPill,
  },
  edit: {
    justifyContent: "center",
    minHeight: 96,
    paddingHorizontal: 6,
  },
  editLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
});
