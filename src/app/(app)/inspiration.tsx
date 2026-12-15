import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CampaignBanner } from "@/components/campaign-banner";
import { Chip } from "@/components/chip";
import { CreatorRow } from "@/components/creator-row";
import { FeedGrid } from "@/components/feed-grid";
import { FittingInvite } from "@/components/fitting-invite";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { SectionHeading } from "@/components/section-heading";
import { colors, fonts, radius, WIDE_SCREEN, widePage } from "@/constants/theme";
import {
  type Creator,
  creatorsIn,
  FEED_FILTERS,
  FEED_TABS,
  type FeedFilter,
  type FeedItem,
  type FeedTab,
  filterFeed,
  getFeed,
  searchInspiration,
} from "@/lib/feed";
import { useSession } from "@/lib/session";

type FeedState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; items: FeedItem[] };
// Inspiration has no pieces for sale, so nothing in it can be saved to the Shop's Saved.
const NO_SAVED = new Set<string>();

/** P7: creators for you, then For you, Following, Your uploads and Saved, filtered by type. D2: search posts. W1: the Fitting invitation. */
export default function Inspiration() {
  const userId = useSession().session?.user.id;
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [tab, setTab] = useState<FeedTab>("for_you");
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [feed, setFeed] = useState<FeedState>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [creators, setCreators] = useState<Creator[]>([]);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      setFeed({ status: "loading" });
      (searched ? searchInspiration(searched) : getFeed(tab, userId)).then((result) => {
        if (current) {
          setFeed(result.ok ? { status: "loaded", items: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, [tab, userId, searched]),
  );

  useEffect(() => {
    let current = true;
    getFeed("for_you", userId).then((result) => {
      if (current && result.ok) {
        setCreators(creatorsIn(result.value, userId));
      }
    });
    return () => {
      current = false;
    };
  }, [userId]);

  function chooseTab(next: FeedTab) {
    setTab(next);
    setQuery("");
    setSearched("");
  }

  const items = feed.status === "loaded" ? filterFeed(feed.items, filter) : [];
  const searchField = (
    <SearchField
      label="Search inspiration"
      value={query}
      onChangeText={setQuery}
      onSubmit={() => setSearched(query.trim())}
      style={isWide && styles.searchWide}
    />
  );
  const filterChips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {FEED_FILTERS.map((option) => (
        <Chip key={option.filter} label={option.label} selected={filter === option.filter} onPress={() => setFilter(option.filter)} />
      ))}
    </ScrollView>
  );

  // On wide screens these sit in the header bar; phones have no room there, so they head the page.
  const createButtons = userId ? (
    <>
      <Pressable accessibilityRole="button" onPress={() => router.push("/capture")} style={[styles.sell, isWide ? styles.sellWide : styles.sellPhone]}>
        <Icon name="video" size={18} color={colors.surface} />
        <Text style={styles.sellLabel} numberOfLines={2}>
          Sell your wardrobe in one upload
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push("/new-post")} style={styles.newPost}>
        <Text style={styles.newPostLabel}>New post</Text>
      </Pressable>
    </>
  ) : null;

  return (
    <ScrollView style={styles.screen}>
      <PageHeader actions={isWide ? createButtons : undefined} />
      <View style={[styles.content, isWide && styles.contentWide]}>
        {isWide || !createButtons ? null : <View style={styles.titleRow}>{createButtons}</View>}
        <CampaignBanner />
        {userId ? <FittingInvite /> : null}
        {creators.length > 0 ? (
          <View style={styles.creators}>
            <SectionHeading plain="Creators" italic="for you" />
            <CreatorRow creators={creators} />
          </View>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={styles.tabs}>
          {FEED_TABS.map((option) => (
            <Pressable
              key={option.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: !searched && tab === option.tab }}
              onPress={() => chooseTab(option.tab)}
              style={[styles.tab, !searched && tab === option.tab && styles.tabSelected]}
            >
              <Text style={styles.tabLabel}>{option.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {isWide ? (
          <View style={styles.filtersRowWide}>
            {filterChips}
            {searchField}
          </View>
        ) : (
          <>
            {searchField}
            {filterChips}
          </>
        )}
        {searched ? (
          <View style={styles.searchedRow}>
            <Text style={styles.searchedText}>Results for “{searched}”</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setQuery("");
                setSearched("");
              }}
            >
              <Text style={styles.clear}>Clear search</Text>
            </Pressable>
          </View>
        ) : null}
        {feed.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {feed.status === "error" ? <FormError message={feed.message} /> : null}
        {feed.status === "loaded" && items.length === 0 ? <Text style={styles.empty}>{searched ? "Nothing matches that search yet." : emptyMessage(tab, filter)}</Text> : null}
        {items.length > 0 ? <FeedGrid items={items} savedIds={NO_SAVED} onToggleSave={() => undefined} /> : null}
      </View>
    </ScrollView>
  );
}

function emptyMessage(tab: FeedTab, filter: FeedFilter): string {
  if (filter !== "all") {
    return "Nothing of this kind here yet.";
  }
  switch (tab) {
    case "following":
      return "Follow people to see their posts here.";
    case "uploads":
      return "Your posts will appear here.";
    case "saved":
      return "Posts you save to References appear here.";
    case "for_you":
      return "Nothing here yet. Check back soon.";
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  contentWide: widePage,

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  sell: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.cobalt,
  },
  sellPhone: {
    flex: 1,
  },
  sellWide: {
    paddingHorizontal: 18,
  },
  sellLabel: {
    flexShrink: 1,
    textAlign: "center",
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.surface,
  },
  newPost: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  newPostLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
  },
  filtersRowWide: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  // Up to 360 wide, shrinking first so the buttons beside it stay visible.
  searchWide: {
    flexBasis: 360,
    flexShrink: 1,
    minWidth: 180,
  },
  tabs: {
    gap: 8,
  },
  tab: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  tabSelected: {
    borderColor: colors.highlight,
    backgroundColor: colors.highlight,
  },
  tabLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  filters: {
    gap: 8,
  },
  creators: {
    gap: 14,
    marginTop: 12,
    marginBottom: 8,
  },
  searchedRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
  },
  searchedText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  clear: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
});
