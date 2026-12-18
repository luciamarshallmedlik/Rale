import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CampaignBanner } from "@/components/campaign-banner";
import { CreatorRail } from "@/components/creator-rail";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { ALL_COVERS, OccasionTiles } from "@/components/occasion-tiles";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import { type CreatorRail as Rail, creatorRails, type OccasionMatch, railsForOccasion } from "@/lib/creator-rails";
import { creatorsIn, type FeedItem, getFeed, getForYouAlongside, searchInspiration } from "@/lib/feed";
import { NO_FILTERS, type Result, searchShop } from "@/lib/listings";
import { createPlannedOccasion, getOccasionCovers, getOccasions, type Occasion } from "@/lib/occasions";
import { getLinkedListings } from "@/lib/posts";
import { useSession } from "@/lib/session";
import { getSharedPieces } from "@/lib/wardrobe";

type Tab = "for_you" | "saved";
type Loaded<T> = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; value: T };
// Inspiration has no pieces for sale, so nothing in it can be saved to the Shop's Saved.
const NO_SAVED = new Set<string>();

/** P7, as in the prototype: a way to sell my wardrobe, my occasions, a search as on the Shop, then For you (a row per creator) or Saved. My own posts are in Wardrobe → Posts. */
export default function Inspiration() {
  const userId = useSession().session?.user.id;
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  // Saving a post to References links here with ?tab=saved.
  const opened = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(opened === "saved" ? "saved" : "for_you");
  const [typed, setTyped] = useState("");
  const [searched, setSearched] = useState("");
  // Rails for the search they were loaded for, so a new search shows loading rather than the last results.
  const [loadedRails, setLoadedRails] = useState<{ searched: string; rails: Loaded<Rail[]> } | null>(null);
  const rails: Loaded<Rail[]> = loadedRails?.searched === searched ? loadedRails.rails : { status: "loading" };
  const [saved, setSaved] = useState<Loaded<FeedItem[]>>({ status: "loading" });
  const [occasions, setOccasions] = useState<Occasion[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [occasionId, setOccasionId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [occasionError, setOccasionError] = useState<string | null>(null);
  const [match, setMatch] = useState<OccasionMatch | null>(null);
  const occasion = occasions.find((item) => item.id === occasionId) ?? null;
  const postIds = rails.status === "loaded" ? rails.value.flatMap((rail) => rail.posts.map((post) => post.id)) : null;
  const postKey = postIds?.join(",");

  useEffect(() => {
    let current = true;
    loadRails(userId, searched).then((result) => {
      if (current) {
        setLoadedRails({ searched, rails: result.ok ? { status: "loaded", value: result.value } : { status: "error", message: result.message } });
      }
    });
    return () => {
      current = false;
    };
  }, [userId, searched]);

  function search(text: string) {
    setTyped(text);
    setSearched(text.trim());
    setTab("for_you");
  }

  useFocusEffect(
    useCallback(() => {
      if (tab !== "saved") {
        return;
      }
      let current = true;
      getFeed("saved", userId).then((result) => {
        if (current) {
          setSaved(result.ok ? { status: "loaded", value: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, [tab, userId]),
  );

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    getOccasions().then(async (list) => {
      if (!current) {
        return;
      }
      if (!list.ok) {
        setOccasionError(list.message);
        return;
      }
      setOccasions(list.value);
      const pictures = await getOccasionCovers([{ id: ALL_COVERS, name: "All", filters: NO_FILTERS, brief: "", looksFor: [] }, ...list.value]);
      if (current) {
        if (pictures.ok) {
          setCovers(pictures.value);
        } else {
          setOccasionError(pictures.message);
        }
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  // Choosing an occasion runs its Shop search, so Inspiration leads with posts linking to the pieces it finds.
  useEffect(() => {
    if (!occasion || !postKey) {
      return;
    }
    let current = true;
    Promise.all([searchShop(occasion.filters, occasion.looksFor), getLinkedListings(postKey.split(","))]).then(([listings, linked]) => {
      if (!current) {
        return;
      }
      if (!listings.ok || !linked.ok) {
        setOccasionError(!listings.ok ? listings.message : !linked.ok ? linked.message : null);
        return;
      }
      setOccasionError(null);
      setMatch({ occasion, listingIds: new Set(listings.value.map((listing) => listing.id)), linkedListings: linked.value });
    });
    return () => {
      current = false;
    };
  }, [occasion, postKey]);

  async function addOccasion(name: string, brief: string): Promise<Result<unknown>> {
    const result = await createPlannedOccasion(name, NO_FILTERS, brief);
    if (result.ok) {
      setOccasions((list) => [...list, result.value.occasion]);
      setOccasionId(result.value.occasion.id);
    }
    return result;
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        <Pressable accessibilityRole="link" onPress={() => router.push("/sell")} style={[styles.sell, isWide && styles.sellWide]}>
          <Icon name="video" size={16} color={colors.surface} />
          <Text style={styles.sellLabel}>Sell your wardrobe in one upload</Text>
        </Pressable>
        <CampaignBanner />
        <OccasionTiles
          covers={covers}
          occasions={occasions}
          selectedId={occasionId}
          onSelect={setOccasionId}
          onAdd={() => setCreating(true)}
        />
        <FormError message={occasionError} />
        {/* As on the Shop: the occasion's name, then a search. Side by side on wide screens. */}
        <View style={[styles.heading, isWide && styles.headingWide]}>
          <Text accessibilityRole="header" style={styles.title}>
            {occasion ? occasion.name : "All"}
          </Text>
          <View style={isWide && styles.searchWide}>
            <SearchField label="Search" value={typed} onChangeText={(text) => (text === "" ? search("") : setTyped(text))} onSubmit={() => search(typed)} />
          </View>
        </View>
        <View accessibilityRole="tablist" style={styles.tabs}>
          <TabButton label="For you" selected={tab === "for_you"} onPress={() => setTab("for_you")} />
          <TabButton label="Saved" selected={tab === "saved"} onPress={() => setTab("saved")} icon />
        </View>
        {tab === "for_you" ? (
          <ForYou rails={rails} occasion={occasionError ? null : occasion} match={match && match.occasion.id === occasionId ? match : null} searched={searched} />
        ) : (
          <Saved saved={saved} />
        )}
      </View>
      {creating ? (
        <OccasionNameDialog
          title="What’s the occasion?"
          initialName=""
          submitLabel="Create occasion"
          onSubmit={addOccasion}
          briefCategories={BRIEF_CATEGORIES}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </ScrollView>
  );
}

async function loadRails(userId: string | undefined, searched: string): Promise<Result<Rail[]>> {
  if (!searched) {
    const loaded = await getForYouAlongside(userId, getSharedPieces);
    return loaded.ok ? { ok: true, value: creatorRails(loaded.value.feed, loaded.value.alongside, userId) } : loaded;
  }
  const found = await searchInspiration(searched);
  if (!found.ok) {
    return found;
  }
  const pieces = await getSharedPieces(creatorsIn(found.value, userId).map((creator) => creator.id));
  return pieces.ok ? { ok: true, value: creatorRails(found.value, pieces.value, userId) } : pieces;
}

type ForYouProps = { rails: Loaded<Rail[]>; occasion: Occasion | null; match: OccasionMatch | null; searched: string };

function ForYou({ rails, occasion, match, searched }: ForYouProps) {
  // While a chosen occasion's matches load, show loading rather than everything.
  if (rails.status === "loading" || (occasion && !match)) {
    return <ActivityIndicator color={colors.ink} />;
  }
  if (rails.status === "error") {
    return <FormError message={rails.message} />;
  }
  if (rails.value.length === 0) {
    return <Text style={styles.empty}>{searched ? `Nothing matches “${searched}” yet` : "Nothing here yet. Check back soon."}</Text>;
  }
  const { matching, rest } = railsForOccasion(rails.value, match);
  return (
    <View style={styles.rails}>
      {matching.map((rail) => (
        <CreatorRail key={rail.creator.id} rail={rail} />
      ))}
      {/* Like the Shop, an occasion leads with what suits it; the rest of For you follows so the page is never empty. */}
      {occasion && matching.length === 0 ? <Text style={styles.empty}>{`Nothing for ${occasion.name} yet. Here’s more for you.`}</Text> : null}
      {occasion && matching.length > 0 && rest.length > 0 ? <Text style={styles.more}>More for you</Text> : null}
      {rest.map((rail) => (
        <CreatorRail key={`rest-${rail.creator.id}`} rail={rail} />
      ))}
    </View>
  );
}

function Saved({ saved }: { saved: Loaded<FeedItem[]> }) {
  if (saved.status === "loading") {
    return <ActivityIndicator color={colors.ink} />;
  }
  if (saved.status === "error") {
    return <FormError message={saved.message} />;
  }
  if (saved.value.length === 0) {
    return <Text style={styles.empty}>Nothing saved here yet</Text>;
  }
  return <FeedGrid items={saved.value} savedIds={NO_SAVED} onToggleSave={() => undefined} />;
}

function TabButton({ label, selected, onPress, icon = false }: { label: string; selected: boolean; onPress: () => void; icon?: boolean }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && styles.tabSelected]}
    >
      {icon ? <Icon name="bookmark" size={15} color={colors.ink} filled={selected} /> : null}
      <Text style={styles.tabLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },
  contentWide: widePage,
  sell: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.cobalt,
  },
  // On wide screens the button fits its words instead of stretching across the page.
  sellWide: {
    alignSelf: "flex-start",
    paddingHorizontal: 24,
  },
  sellLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.surface,
  },
  heading: { gap: 14, marginTop: 4 },
  headingWide: { flexDirection: "row", alignItems: "center", gap: 18 },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink },
  searchWide: { flex: 1, maxWidth: 560 },
  tabs: {
    flexDirection: "row",
    gap: 8,
    marginTop: -6,
  },
  tab: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.chip,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  tabSelected: {
    borderColor: colors.highlight,
    backgroundColor: colors.highlight,
  },
  tabLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  rails: {
    gap: 18,
  },
  more: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 24, color: colors.ink },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
});
