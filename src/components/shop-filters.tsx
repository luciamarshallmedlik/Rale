import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { colors, fonts, radius } from "@/constants/theme";
import { DELIVERY_SPEEDS, PRICE_RANGES, type ShopFilters, type ShopOptions, type SoldBy } from "@/lib/listings";

const SOLD_BY: { value: SoldBy; label: string; hint?: string }[] = [
  { value: "everyone", label: "Everyone" },
  { value: "individuals", label: "Individuals", hint: "Secondhand from people’s wardrobes" },
  { value: "brands", label: "Brands", hint: "Archive pieces, unworn returns and samples" },
];

type ShopFiltersPanelProps = {
  options: ShopOptions;
  filters: ShopFilters;
  onChange: (filters: ShopFilters) => void;
  onApply: () => void;
  onClear: () => void;
};

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function ShopFiltersPanel({ options, filters, onChange, onApply, onClear }: ShopFiltersPanelProps) {
  const set = (changes: Partial<ShopFilters>) => onChange({ ...filters, ...changes });

  return (
    <View style={styles.panel}>
      <Section title="Sold by" stacked>
        {SOLD_BY.map((option) => {
          const selected = filters.soldBy === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => set({ soldBy: option.value })}
              style={[styles.card, selected && styles.cardSelected]}
            >
              <Text style={[styles.cardLabel, selected && styles.selectedText]}>{option.label}</Text>
              {option.hint ? <Text style={[styles.cardHint, selected && styles.selectedText]}>{option.hint}</Text> : null}
            </Pressable>
          );
        })}
      </Section>
      <Section title="Size">
        {options.sizes.map((size) => (
          <Chip key={size} label={size} selected={filters.sizes.includes(size)} onPress={() => set({ sizes: toggle(filters.sizes, size) })} />
        ))}
      </Section>
      <Section title="Price">
        {PRICE_RANGES.map((range) => {
          const selected = filters.priceRange?.label === range.label;
          return (
            <Chip key={range.label} label={range.label} selected={selected} onPress={() => set({ priceRange: selected ? null : range })} />
          );
        })}
      </Section>
      <Section title="Colour">
        {options.colours.map((colour) => (
          <Chip
            key={colour}
            label={colour}
            selected={filters.colours.includes(colour)}
            onPress={() => set({ colours: toggle(filters.colours, colour) })}
          />
        ))}
      </Section>
      <Section title="Brand">
        {options.brands.map((brand) => (
          <Chip
            key={brand.id}
            label={brand.name}
            selected={filters.brandIds.includes(brand.id)}
            onPress={() => set({ brandIds: toggle(filters.brandIds, brand.id) })}
          />
        ))}
      </Section>
      <Section title="Condition">
        {options.conditions.map((condition) => (
          <Chip
            key={condition}
            label={condition}
            selected={filters.conditions.includes(condition)}
            onPress={() => set({ conditions: toggle(filters.conditions, condition) })}
          />
        ))}
      </Section>
      <Section title="Delivery">
        {DELIVERY_SPEEDS.map(({ speed, label }) => (
          <Chip
            key={speed}
            label={label}
            selected={filters.deliverySpeeds.includes(speed)}
            onPress={() => set({ deliverySpeeds: toggle(filters.deliverySpeeds, speed) })}
          />
        ))}
      </Section>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onClear} style={styles.clear}>
          <Text style={styles.clearLabel}>Clear</Text>
        </Pressable>
        <View style={styles.apply}>
          <Button label="Show results" onPress={onApply} />
        </View>
      </View>
    </View>
  );
}

function Section({ title, stacked = false, children }: { title: string; stacked?: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={stacked ? styles.stack : styles.wrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  stack: {
    gap: 8,
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  card: {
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
    color: colors.muted,
  },
  selectedText: {
    color: colors.background,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  clear: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  clearLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  apply: {
    flex: 1,
  },
});
