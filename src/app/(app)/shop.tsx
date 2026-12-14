import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { ListingGrid } from "@/components/listing-grid";
import { OccasionNameDialog } from "@/components/occasion-name-dialog";
import { OccasionPills } from "@/components/occasion-pills";
import { OccasionsBand } from "@/components/occasions-band";
import { SearchField } from "@/components/search-field";
import { PageHeader } from "@/components/page-header";
import { ShopFiltersPanel } from "@/components/shop-filters";
import { DeliveryPanel, RulesPanel, type ShopPanel, ShopToolbar } from "@/components/shop-toolbar";
import { colors, fonts, WIDE_PAGE_MARGIN, WIDE_SCREEN } from "@/constants/theme";
import {
  activeFilterCount,
  type DeliverySpeed,
  getShopOptions,
  type ListingSummary,
  NO_FILTERS,
  type Result,
  searchShop,
  type ShopFilters,
  type ShopOptions,
} from "@/lib/listings";
import {
  createOccasion,
  deleteOccasion,
  getOccasionCovers,
  getOccasions,
  type Occasion,
  renameOccasion,
  saveOccasionFilters,
} from "@/lib/occasions";
import { type FittingAnswers, filtersFromFitting, getMyFitting, suggestedOccasions } from "@/lib/fitting";
import { getSavedListings, useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type Results = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; listings: ListingSummary[] };
type Response = Exclude<Results, { status: "loading" }> & { request: string };
type Dialog = { kind: "new" } | { kind: "rename"; occasion: Occasion } | null;

export default function Shop() {
  const { session } = useSession();
  const userId = session?.user.id;
  const { occasion: occasionParam } = useLocalSearchParams<{ occasion?: string }>();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_SCREEN;

  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [allFilters, setAllFilters] = useState<ShopFilters>(NO_FILTERS);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<ShopOptions | null>(null);
  const [openPanel, setOpenPanel] = useState<ShopPanel | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fitting, setFitting] = useState<FittingAnswers | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<Response | null>(null);
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  const selected = occasions.find((occasion) => occasion.id === selectedId) ?? null;
  const filters = selected ? selected.filters : allFilters;
  const title = selected ? selected.name : "All";
  const request = JSON.stringify({ savedOnly, filters });
  const results: Results = response?.request === request ? response : { status: "loading" };

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    getMyFitting().then((result) => current && result.ok && setFitting(result.value?.answers ?? null));
    getOccasions().then((result) => {
      if (!current) {
        return;
      }
      if (result.ok) {
        setOccasions(result.value);
        const opened = result.value.find((occasion) => occasion.id === occasionParam);
        if (opened) {
          setSelectedId(opened.id);
          setQuery(opened.filters.query);
        }
      } else {
        setError(result.message);
      }
    });
    return () => {
      current = false;
    };
  }, [userId, occasionParam]);

  useEffect(() => {
    let current = true;
    getOccasionCovers(occasions).then((result) => {
      if (current && result.ok) {
        setCovers(result.value);
      }
    });
    return () => {
      current = false;
    };
  }, [occasions]);

  useEffect(() => {
    let current = true;
    const load = savedOnly && userId ? getSavedListings(userId) : searchShop(filters);
    load.then((result) => {
      if (current) {
        setResponse(
          result.ok
            ? { request, status: "loaded", listings: result.value }
            : { request, status: "error", message: result.message },
        );
      }
    });
    return () => {
      current = false;
    };
  }, [request, filters, savedOnly, userId]);

  async function applyFilters(next: ShopFilters) {
    setQuery(next.query);
    if (!selected) {
      setAllFilters(next);
      return;
    }
    setOccasions((list) => list.map((occasion) => (occasion.id === selected.id ? { ...occasion, filters: next } : occasion)));
    const result = await saveOccasionFilters(selected.id, next);
    setError(result.ok ? null : result.message);
  }

  function selectOccasion(id: string | null) {
    const next = occasions.find((occasion) => occasion.id === id);
    setSelectedId(id);
    setQuery(next ? next.filters.query : allFilters.query);
    setOpenPanel(null);
    setSavedOnly(false);
  }

  async function togglePanel(panel: ShopPanel) {
    setOpenPanel((open) => (open === panel ? null : panel));
    if (panel === "filters" && !options) {
      const result = await getShopOptions();
      if (result.ok) {
        setOptions(result.value);
      } else {
        setError(result.message);
      }
    }
  }

  async function addOccasion(name: string): Promise<Result<unknown>> {
    const result = await createOccasion(name, startingFilters);
    if (result.ok) {
      setOccasions((list) => [...list, result.value]);
      setSelectedId(result.value.id);
      setQuery("");
      setSavedOnly(false);
    }
    return result;
  }

  async function rename(occasion: Occasion, name: string): Promise<Result<unknown>> {
    const result = await renameOccasion(occasion.id, name);
    if (result.ok) {
      setOccasions((list) => list.map((item) => (item.id === occasion.id ? { ...item, name: name.trim() } : item)));
    }
    return result;
  }

  async function remove(occasion: Occasion) {
    const result = await deleteOccasion(occasion.id);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const remaining = occasions.filter((item) => item.id !== occasion.id);
    setOccasions(remaining);
    if (remaining.length === 0) {
      setEditing(false);
    }
    if (selectedId === occasion.id) {
      selectOccasion(null);
    }
  }

  const startingFilters = fitting ? filtersFromFitting(fitting) : NO_FILTERS;
  const startsFromFitting = startingFilters.colours.length + startingFilters.fabrics.length > 0;
  const deliverySpeed: DeliverySpeed | null = filters.deliverySpeeds[0] ?? null;

  const searchField = (
    <SearchField
      label={`Search ${title}`}
      value={query}
      onChangeText={setQuery}
      onSubmit={() => applyFilters({ ...filters, query })}
      style={wide && styles.searchWide}
    />
  );
  const toolbar = (
    <ShopToolbar
      openPanel={openPanel}
      onTogglePanel={togglePanel}
      deliverySpeed={deliverySpeed}
      filterCount={activeFilterCount(filters)}
      savedOnly={savedOnly}
      onToggleSaved={() => setSavedOnly((on) => !on)}
    />
  );

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={[styles.content, wide && styles.contentWide]}>
        {userId ? <OccasionsBand occasions={occasions} covers={covers} onSelect={selectOccasion} /> : null}
        <OccasionPills
          occasions={occasions}
          selectedId={selectedId}
          editing={editing}
          onSelect={selectOccasion}
          onAdd={() => setDialog({ kind: "new" })}
          onToggleEdit={() => setEditing((on) => !on)}
          onRename={(occasion) => setDialog({ kind: "rename", occasion })}
          onRemove={remove}
        />
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>
            {title}
          </Text>
          {wide ? null : searchField}
        </View>
        <View style={wide && styles.toolbarRowWide}>
          <View style={wide && styles.toolbarWide}>{toolbar}</View>
          {wide ? searchField : null}
        </View>
        {openPanel === "rules" ? <RulesPanel /> : null}
        {openPanel === "delivery" ? (
          <DeliveryPanel
            selected={deliverySpeed}
            onSelect={(speed) => applyFilters({ ...filters, deliverySpeeds: speed ? [speed] : [] })}
          />
        ) : null}
        {openPanel === "filters" && options ? (
          <ShopFiltersPanel options={options} filters={filters} onChange={applyFilters} />
        ) : null}
        <FormError message={error ?? saveError} />
        <ShopResults
          results={results}
          savedOnly={savedOnly}
          savedIds={savedIds}
          onToggleSave={toggleSave}
          onClearFilters={() => applyFilters(NO_FILTERS)}
        />
      </View>
      {dialog?.kind === "new" ? (
        <OccasionNameDialog
          title="What’s the occasion?"
          initialName=""
          submitLabel="Create occasion"
          onSubmit={addOccasion}
          suggestions={fitting ? suggestedOccasions(fitting, occasions.map((occasion) => occasion.name)) : []}
          note={startsFromFitting ? "It starts with your Fitting colours and fabrics. Change them in Filters." : undefined}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "rename" ? (
        <OccasionNameDialog
          title="Rename occasion"
          initialName={dialog.occasion.name}
          submitLabel="Save name"
          onSubmit={(name) => rename(dialog.occasion, name)}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </ScrollView>
  );
}

type ShopResultsProps = {
  results: Results;
  savedOnly: boolean;
  savedIds: Set<string>;
  onToggleSave: (listingId: string) => void;
  onClearFilters: () => void;
};

function ShopResults({ results, savedOnly, savedIds, onToggleSave, onClearFilters }: ShopResultsProps) {
  if (results.status === "loading") {
    return <ActivityIndicator color={colors.ink} style={styles.loading} />;
  }
  if (results.status === "error") {
    return <FormError message={results.message} />;
  }
  if (results.listings.length === 0) {
    return savedOnly ? (
      <Text style={[styles.emptyText, styles.savedEmpty]}>Nothing saved here yet</Text>
    ) : (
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
  contentWide: {
    gap: 18,
    paddingHorizontal: WIDE_PAGE_MARGIN,
    paddingTop: 32,
    paddingBottom: 96,
  },
  titleRow: {
    gap: 10,
    marginTop: 6,
  },
  toolbarWide: {
    flexShrink: 0,
  },
  toolbarRowWide: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 40,
    color: colors.ink,
  },
  titleWide: {
    fontSize: 52,
    lineHeight: 56,
  },
  // Up to 360 wide, shrinking first so the buttons beside it stay visible.
  searchWide: {
    flexBasis: 360,
    flexShrink: 1,
    minWidth: 180,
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
  savedEmpty: {
    marginTop: 28,
    color: colors.muted,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
