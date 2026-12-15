import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { type ListingFeedback, ListingGrid } from "@/components/listing-grid";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { ALL_COVERS, OccasionTiles } from "@/components/occasion-tiles";
import { KeywordChips, keywordsFrom } from "@/components/keyword-chips";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { ShopFiltersPanel } from "@/components/shop-filters";
import { DeliveryPanel, type ShopPanel, ShopToolbar } from "@/components/shop-toolbar";
import { colors, fonts, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import {
  activeFilterCount,
  type DeliverySpeed,
  getShopOptions,
  NO_FILTERS,
  type Result,
  searchShop,
  type ShopFilters,
  type ShopListing,
  type ShopOptions,
} from "@/lib/listings";
import {
  createPlannedOccasion,
  getOccasionCovers,
  getOccasions,
  type Occasion,
  saveOccasionFilters,
} from "@/lib/occasions";
import { addOccasionSignal, getOccasionSignals } from "@/lib/occasion-signals";
import { type OccasionSignal, type OccasionSignalKind, rankForOccasion } from "@/lib/occasion-taste";
import { type FittingAnswers, filtersFromFitting, getMyFitting, suggestedOccasions } from "@/lib/fitting";
import { useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type Results = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; listings: ShopListing[] };
type Response = Exclude<Results, { status: "loading" }> & { request: string };

const NO_TERMS: string[] = [];
/** My search narrows the feed on top of an occasion's saved keywords, until I add it to the occasion. */
function withSearch(filters: ShopFilters, searched: string): ShopFilters {
  return searched ? { ...filters, query: [...keywordsFrom(filters.query), searched].join(", ") } : filters;
}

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
  const [options, setOptions] = useState<ShopOptions | null>(null);
  const [openPanel, setOpenPanel] = useState<ShopPanel | null>(null);
  const [fitting, setFitting] = useState<FittingAnswers | null>(null);
  const [creating, setCreating] = useState(false);
  const [typed, setTyped] = useState("");
  const [searched, setSearched] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<Response | null>(null);
  const [loadedSignals, setLoadedSignals] = useState<{ occasionId: string; list: OccasionSignal[] } | null>(null);
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  const selected = occasions.find((occasion) => occasion.id === selectedId) ?? null;
  const filters = selected ? selected.filters : allFilters;
  const title = selected ? selected.name : "All";
  const looksFor = selected ? selected.looksFor : NO_TERMS;
  const signals = loadedSignals && loadedSignals.occasionId === selectedId ? loadedSignals.list : [];
  const request = JSON.stringify({ feedFilters: withSearch(filters, searched), looksFor });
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
    getOccasionCovers([{ id: ALL_COVERS, name: "All", filters: NO_FILTERS, brief: "", looksFor: [] }, ...occasions]).then((result) => {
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
    searchShop(withSearch(filters, searched), looksFor).then((result) => {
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
  }, [request, filters, searched, looksFor]);

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    let current = true;
    getOccasionSignals(selectedId).then((result) => {
      if (!current) {
        return;
      }
      if (result.ok) {
        setLoadedSignals({ occasionId: selectedId, list: result.value });
      } else {
        setError(result.message);
      }
    });
    return () => {
      current = false;
    };
  }, [selectedId]);

  async function applyFilters(next: ShopFilters) {
    if (!selected) {
      setAllFilters(next);
      return;
    }
    setOccasions((list) => list.map((occasion) => (occasion.id === selected.id ? { ...occasion, filters: next } : occasion)));
    const result = await saveOccasionFilters(selected.id, next);
    setError(result.ok ? null : result.message);
  }

  function search(text: string) {
    setTyped(text);
    setSearched(text.replace(/,/g, " ").trim());
  }

  async function addSearchToOccasion() {
    const keywords = keywordsFrom(filters.query);
    const keyword = searched.toLowerCase();
    search("");
    if (!keywords.includes(keyword)) {
      await applyFilters({ ...filters, query: [...keywords, keyword].join(", ") });
    }
  }

  function selectOccasion(id: string | null) {
    setSelectedId(id);
    search("");
    setOpenPanel(null);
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

  async function addOccasion(name: string, brief: string): Promise<Result<unknown>> {
    const result = await createPlannedOccasion(name, startingFilters, brief);
    if (!result.ok) {
      return result;
    }
    const { occasion, planError } = result.value;
    setOccasions((list) => [...list, occasion]);
    setSelectedId(occasion.id);
    search("");
    setError(planError);
    return result;
  }

  async function recordSignal(listingId: string, signal: OccasionSignalKind) {
    const listing = results.status === "loaded" ? results.listings.find((item) => item.id === listingId) : undefined;
    if (!selectedId || !listing) {
      return;
    }
    setLoadedSignals({ occasionId: selectedId, list: [...signals, { listingId, signal, listing }] });
    const result = await addOccasionSignal(selectedId, listingId, signal);
    if (!result.ok) {
      setError(result.message);
    }
  }

  function toggleSaveHere(listingId: string) {
    if (!savedIds.has(listingId)) {
      void recordSignal(listingId, "saved");
    }
    toggleSave(listingId);
  }

  const startingFilters = fitting ? filtersFromFitting(fitting) : NO_FILTERS;
  const startsFromFitting = startingFilters.colours.length + startingFilters.fabrics.length > 0;
  const deliverySpeed: DeliverySpeed | null = filters.deliverySpeeds[0] ?? null;

  const searchBar = (
    <View style={[styles.search, wide && styles.searchWide]}>
      <SearchField
        label={`Search ${title}`}
        value={typed}
        onChangeText={(text) => (text === "" ? search("") : setTyped(text))}
        onSubmit={() => search(typed)}
        style={styles.searchField}
      />
      {selected && searched ? (
        <Pressable accessibilityRole="button" onPress={addSearchToOccasion} style={styles.addSearch}>
          <Text style={styles.addSearchText} numberOfLines={1}>
            Add to {selected.name}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
  const toolbar = (
    <ShopToolbar
      openPanel={openPanel}
      onTogglePanel={togglePanel}
      deliverySpeed={deliverySpeed}
      filterCount={activeFilterCount(filters)}
    />
  );

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={[styles.content, wide && styles.contentWide]}>
        <OccasionTiles
          covers={covers}
          occasions={occasions}
          selectedId={selectedId}
          onSelect={selectOccasion}
          onAdd={() => setCreating(true)}
        />
        <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>
          {title}
        </Text>
        <View style={wide && styles.toolbarRowWide}>
          {toolbar}
          {searchBar}
        </View>
        <KeywordChips query={filters.query} onChange={(next) => applyFilters({ ...filters, query: next })} />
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
          results={results.status === "loaded" && selected ? { ...results, listings: rankForOccasion(results.listings, signals) } : results}
          savedIds={savedIds}
          onToggleSave={selected ? toggleSaveHere : toggleSave}
          onOpen={selected ? (listingId) => void recordSignal(listingId, "opened") : undefined}
          onFeedback={selected ? (listingId: string, feedback: ListingFeedback) => void recordSignal(listingId, feedback) : undefined}
          onClearFilters={() => {
            search("");
            void applyFilters(NO_FILTERS);
          }}
        />
      </View>
      {creating ? (
        <OccasionNameDialog
          title="What’s the occasion?"
          initialName=""
          submitLabel="Create occasion"
          onSubmit={addOccasion}
          briefCategories={BRIEF_CATEGORIES}
          suggestions={fitting ? suggestedOccasions(fitting, occasions.map((occasion) => occasion.name)) : []}
          note={startsFromFitting ? "It starts with your Fitting colours and fabrics. Change them in Filters." : undefined}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </ScrollView>
  );
}

type ShopResultsProps = {
  results: Results;
  savedIds: Set<string>;
  onToggleSave: (listingId: string) => void;
  onOpen?: (listingId: string) => void;
  onFeedback?: (listingId: string, feedback: ListingFeedback) => void;
  onClearFilters: () => void;
};

function ShopResults({ results, savedIds, onToggleSave, onOpen, onFeedback, onClearFilters }: ShopResultsProps) {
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
  return <ListingGrid listings={results.listings} savedIds={savedIds} onToggleSave={onToggleSave} onOpen={onOpen} onFeedback={onFeedback} />;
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
    ...widePage,
    gap: 18,
    paddingTop: 32,
    paddingBottom: 96,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 40,
    color: colors.ink,
  },
  toolbarRowWide: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 },
  search: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchWide: { flexBasis: 480, flexShrink: 1, minWidth: 240 },
  searchField: { flex: 1 },
  addSearch: { minHeight: 44, justifyContent: "center", maxWidth: 220, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.ink },
  addSearchText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
  titleWide: {
    fontSize: 52,
    lineHeight: 56,
  },
  // Up to 360 wide, shrinking first so the buttons beside it stay visible.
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
