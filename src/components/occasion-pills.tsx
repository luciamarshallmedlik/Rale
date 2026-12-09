import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import type { Occasion } from "@/lib/occasions";

type OccasionPillsProps = {
  occasions: Occasion[];
  selectedId: string | null;
  editing: boolean;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
  onToggleEdit: () => void;
  onRename: (occasion: Occasion) => void;
  onRemove: (occasion: Occasion) => void;
};

/** "All" plus my occasions. While editing, tapping a name renames it and the cross removes it. */
export function OccasionPills({
  occasions,
  selectedId,
  editing,
  onSelect,
  onAdd,
  onToggleEdit,
  onRename,
  onRemove,
}: OccasionPillsProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Pill label="All" selected={selectedId === null} onPress={() => onSelect(null)} />
      {occasions.map((occasion) => (
        <Pill
          key={occasion.id}
          label={occasion.name}
          selected={selectedId === occasion.id}
          onPress={() => (editing ? onRename(occasion) : onSelect(occasion.id))}
          onRemove={editing ? () => onRemove(occasion) : undefined}
        />
      ))}
      {editing ? null : (
        <Pressable accessibilityRole="button" onPress={onAdd} style={[styles.pill, styles.add]}>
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

type PillProps = { label: string; selected: boolean; onPress: () => void; onRemove?: () => void };

function Pill({ label, selected, onPress, onRemove }: PillProps) {
  return (
    <View style={[styles.pill, selected && styles.selected]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityHint={onRemove ? "Renames this occasion" : undefined}
        onPress={onPress}
        style={[styles.pillButton, onRemove && styles.pillButtonEditing]}
      >
        <Text style={styles.label}>{label}</Text>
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
    alignItems: "center",
    gap: 8,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  selected: {
    backgroundColor: colors.highlight,
  },
  pillButton: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  pillButtonEditing: {
    paddingRight: 6,
  },
  add: {
    justifyContent: "center",
    paddingHorizontal: 16,
    borderStyle: "dashed",
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  remove: {
    width: 34,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.6,
  },
  edit: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  editLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: "#4A463F",
    textDecorationLine: "underline",
  },
});
