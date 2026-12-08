import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { ListingGrid } from "@/components/listing-grid";
import { PageHeader } from "@/components/page-header";
import { ShopFiltersPanel } from "@/components/shop-filters";
import { colors, fonts, radius } from "@/constants/theme";
import {
  activeFilterCount,
  getShopOptions,
  type ListingSummary,
  NO_FILTERS,
  searchShop,
  type ShopFilters,
  type ShopOptions,
} from "@/lib/listings";
import { useSavedIds } from "@/lib/saved";

type Results = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; listings: ListingSummary[] };

export default function Shop() {
  const [filters, setFilters] = useState<ShopFilters>(NO_FILTERS);
  const [draft, setDraft] = useState<ShopFilters>(NO_FILTERS);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<ShopOptions | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [results, setResults] = useState<Results>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useEffect(() => {
    let current = true;
    searchShop(filters).then((result) => {
      if (current) {
        setResults(result.ok ? { status: "loaded", listings: result.value } : { status: "error", message: result.message });
      }
    });
    return () => {
      current = false;
    };
  }, [filters]);

  async function openFilters() {
    setDraft(filters);
    setFiltersOpen(true);
    if (!options) {
      const result = await getShopOptions();
      if (result.ok) {
        setOptions(result.value);
      } else {
        setFiltersOpen(false);
        setResults({ status: "error", message: result.message });
      }
    }
  }

  function apply(next: ShopFilters) {
    setResults({ status: "loading" });
    setQuery(next.query);
    setFilters(next);
    setFiltersOpen(false);
  }

  const filterCount = activeFilterCount(filters);

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Shop
        </Text>
        <View style={styles.search}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel="Search the Shop"
            placeholder="Search by piece, brand, colour or fabric"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => apply({ ...filters, query })}
            returnKeyType="search"
            maxLength={100}
            style={styles.searchInput}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: filtersOpen }}
          onPress={filtersOpen ? () => setFiltersOpen(false) : openFilters}
          style={[styles.filterButton, filterCount > 0 && styles.filterButtonActive]}
        >
          <Text style={styles.filterLabel}>{filterCount > 0 ? `Filters (${filterCount})` : "Filters"}</Text>
        </Pressable>
        {filtersOpen && options ? (
          <ShopFiltersPanel
            options={options}
            filters={draft}
            onChange={setDraft}
            onApply={() => apply(draft)}
            onClear={() => setDraft({ ...NO_FILTERS, query: filters.query })}
          />
        ) : null}
        <FormError message={saveError} />
        <ShopResults results={results} savedIds={savedIds} onToggleSave={toggleSave} onClearFilters={() => apply(NO_FILTERS)} />
      </View>
    </ScrollView>
  );
}

type ShopResultsProps = {
  results: Results;
  savedIds: Set<string>;
  onToggleSave: (listingId: string) => void;
  onClearFilters: () => void;
};

function ShopResults({ results, savedIds, onToggleSave, onClearFilters }: ShopResultsProps) {
  if (results.status === "loading") {
    return <ActivityIndicator color={colors.ink} style={styles.loading} />;
  }
  if (results.status === "error") {
    return <FormError message={results.message} />;
  }
  if (results.listings.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Nothing matches that yet</Text>
        <Pressable accessibilityRole="button" onPress={onClearFilters}>
          <Text style={styles.link}>Clear filters</Text>
        </Pressable>
      </View>
    );
  }
  return <ListingGrid listings={results.listings} savedIds={savedIds} onToggleSave={onToggleSave} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    color: colors.ink,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    maxWidth: 560,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  filterButton: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.chipLine,
    borderRadius: radius.pill,
  },
  filterButtonActive: {
    borderColor: colors.ink,
  },
  filterLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  loading: {
    marginTop: 32,
  },
  empty: {
    alignItems: "center",
    gap: 8,
    marginTop: 32,
  },
  emptyText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
