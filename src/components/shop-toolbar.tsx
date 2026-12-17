import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Chip } from "@/components/chip";
import { Icon } from "@/components/icon";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { deliveryLabel, type DeliverySpeed } from "@/lib/listings";

export type ShopPanel = "delivery" | "filters";

type ShopToolbarProps = {
  openPanel: ShopPanel | null;
  onTogglePanel: (panel: ShopPanel) => void;
  deliverySpeed: DeliverySpeed | null;
  filterCount: number;
  showingSaved: boolean;
  onToggleSaved: () => void;
};

/** The row under the search: Delivery speed, Filters, and Saved, which shows the pieces I've saved instead. */
export function ShopToolbar({ openPanel, onTogglePanel, deliverySpeed, filterCount, showingSaved, onToggleSaved }: ShopToolbarProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <ToolButton
        label={deliverySpeed ? deliveryLabel(deliverySpeed) : "Delivery speed"}
        open={openPanel === "delivery"}
        active={deliverySpeed !== null}
        onPress={() => onTogglePanel("delivery")}
        after={<Icon name="chevronDown" size={14} color={colors.ink} />}
      />
      <ToolButton
        label={filterCount > 0 ? `Filters · ${filterCount}` : "Filters"}
        open={openPanel === "filters"}
        active={filterCount > 0}
        onPress={() => onTogglePanel("filters")}
        before={<Icon name="sliders" size={16} color={colors.ink} />}
      />
      <ToolButton
        label="Saved"
        open={false}
        active={showingSaved}
        onPress={onToggleSaved}
        before={<Icon name="bookmark" size={15} color={colors.ink} filled={showingSaved} />}
      />
    </ScrollView>
  );
}

type ToolButtonProps = {
  label: string;
  open: boolean;
  active: boolean;
  onPress: () => void;
  before?: ReactNode;
  after?: ReactNode;
};

function ToolButton({ label, open, active, onPress, before, after }: ToolButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open, selected: active }}
      onPress={onPress}
      style={[styles.button, open && styles.open, active && styles.active]}
    >
      {before}
      <Text style={styles.label}>{label}</Text>
      {after}
    </Pressable>
  );
}

const DELIVERY_CHOICES: { speed: DeliverySpeed | null; label: string; hint: string }[] = [
  { speed: "same_day", label: "Same day", hint: "London only" },
  { speed: "next_day", label: "Next day", hint: "Across the UK" },
  { speed: null, label: "Standard", hint: "No rush, show everything" },
];

type DeliveryPanelProps = { selected: DeliverySpeed | null; onSelect: (speed: DeliverySpeed | null) => void };

/** Three cards side by side on wide screens; on phones, a row of chips like Inspiration's filters. */
export function DeliveryPanel({ selected, onSelect }: DeliveryPanelProps) {
  const wide = useWindowDimensions().width >= WIDE_SCREEN;
  if (!wide) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {DELIVERY_CHOICES.map((choice) => (
          <Chip key={choice.label} label={choice.label} olive selected={choice.speed === selected} onPress={() => onSelect(choice.speed)} />
        ))}
      </ScrollView>
    );
  }
  return (
    <View style={[styles.panel, styles.deliveryRow]}>
      {DELIVERY_CHOICES.map((choice) => {
        const isSelected = choice.speed === selected;
        return (
          <Pressable
            key={choice.label}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(choice.speed)}
            style={[styles.card, isSelected && styles.cardSelected]}
          >
            <Text style={[styles.cardLabel, isSelected && styles.selectedText]}>{choice.label}</Text>
            <Text style={[styles.cardHint, isSelected && styles.selectedText]}>{choice.hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const panelStyle = StyleSheet.create({
  panel: {
    maxWidth: 720,
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
}).panel;

const styles = StyleSheet.create({
  row: {
    gap: 6,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.toolLine,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  open: {
    borderColor: colors.ink,
  },
  active: {
    borderColor: colors.highlight,
    backgroundColor: colors.highlight,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  panel: panelStyle,
  chips: { gap: 8 },
  deliveryRow: {
    flexDirection: "row",
    gap: 8,
  },
  card: {
    flex: 1,
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 14,
  },
  cardSelected: {
    backgroundColor: colors.ink,
  },
  cardLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  cardHint: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  selectedText: {
    color: colors.background,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
});
