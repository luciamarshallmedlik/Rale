import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { ListingGrid } from "@/components/listing-grid";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { ALL_COVERS, OccasionTiles } from "@/components/occasion-tiles";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { ShopFiltersPanel } from "@/components/shop-filters";
import { DeliveryPanel, type ShopPanel, ShopToolbar } from "@/components/shop-toolbar";
import { colors, fonts, italicRoom, WIDE_SCREEN, widePage } from "@/constants/theme";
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
 ListingSummary } from "@/lib/listings";
import { searchClosest } from "@/lib/search-closest";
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
import { getSavedListings, useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

/** `closest`: nothing matched my search, so these are the closest pieces instead. */
type Results = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; listings: ShopListing[]; closest?: boolean };
type Response = Exclude<Results, { status: "loading" }> & { request: string };

const NO_TERMS: string[] = [];
/** My search narrows the feed for now; it isn't saved with an occasion. */
function withSearch(filters: ShopFilters, searched: string): ShopFilters {
  return { ...filters, query: searched };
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
  const [saved, setSaved] = useState<ListingSummary[] | null>(null);

  const selected = occasions.find((occasion) => occasion.id === selectedId) ?? null;
  const filters = selected ? selected.filters : allFilters;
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
    (async () => {
      const result = await searchShop(withSearch(filters, searched), looksFor);
      const closest = result.ok && result.value.length === 0 && searched !== "";
      const shown = closest ? await searchClosest(filters, searched, looksFor) : result;
      if (current) {
        setResponse(
          shown.ok
            ? { request, status: "loaded", listings: shown.value, closest }
            : { request, status: "error", message: shown.message },
        );
      }
    })();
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

  function selectOccasion(id: string | null) {
    setSelectedId(id);
    search("");
    setOpenPanel(null);
  }

  // Delivery speed, Filters and Saved: only one is open at a time.
  async function togglePanel(panel: ShopPanel) {
    setSaved(null);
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

  async function toggleSaved() {
    if (saved) {
      return setSaved(null);
    }
    if (!userId) {
      return;
    }
    setOpenPanel(null);
    const result = await getSavedListings(userId);
    if (result.ok) {
      setSaved(result.value);
    } else {
      setError(result.message);
    }
  }

  const title = selected ? selected.name : "All";
  const searchBar = (
    <SearchField
      label="Search"
      value={typed}
      onChangeText={(text) => (text === "" ? search("") : setTyped(text))}
      onSubmit={() => search(typed)}
    />
  );
  const toolbar = (
    <ShopToolbar
      openPanel={openPanel}
      onTogglePanel={togglePanel}
      deliverySpeed={deliverySpeed}
      filterCount={activeFilterCount(filters)}
      showingSaved={saved !== null}
      onToggleSaved={() => void toggleSaved()}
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
        {/* As in the prototype: the occasion's name, then a search of it. Side by side on wide screens. */}
        <View style={[styles.heading, wide && styles.headingWide]}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <View style={wide && styles.searchWide}>{searchBar}</View>
        </View>
        {toolbar}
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
        {saved ? (
          saved.length > 0 ? (
            <ListingGrid listings={saved} savedIds={savedIds} onToggleSave={toggleSave} />
          ) : (
            <Text style={styles.emptyText}>Pieces you save show here</Text>
          )
        ) : (
        <ShopResults
          results={results.status === "loaded" && selected ? { ...results, listings: rankForOccasion(results.listings, signals) } : results}
          savedIds={savedIds}
          onToggleSave={selected ? toggleSaveHere : toggleSave}
          onOpen={selected ? (listingId) => void recordSignal(listingId, "opened") : undefined}
          searched={searched}
          onClearFilters={() => {
            search("");
            void applyFilters(NO_FILTERS);
          }}
        />
        )}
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
  searched: string;
  onClearFilters: () => void;
};

function ShopResults({ results, savedIds, onToggleSave, onOpen, searched, onClearFilters }: ShopResultsProps) {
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
  return (
    <>
      {results.closest ? <Text style={styles.closest}>Nothing matches “{searched}” exactly, so here are the closest pieces.</Text> : null}
      <ListingGrid listings={results.listings} savedIds={savedIds} onToggleSave={onToggleSave} onOpen={onOpen} />
    </>
  );
}

const styles = StyleSheet.create({
  closest: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 32,
  },
  contentWide: {
    ...widePage,
    gap: 18,
    paddingTop: 32,
    paddingBottom: 96,
  },
  loading: {
    marginTop: 32,
  },
  heading: { gap: 14, marginTop: 4 },
  headingWide: { flexDirection: "row", alignItems: "center", gap: 18 },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink },
  searchWide: { flex: 1, maxWidth: 560 },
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
