import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CampaignBanner } from "@/components/campaign-banner";
import { Chip } from "@/components/chip";
import { CreatorRow } from "@/components/creator-row";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { SectionHeading } from "@/components/section-heading";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  type Creator,
  FEED_FILTERS,
  FEED_TABS,
  type FeedFilter,
  type FeedItem,
  type FeedTab,
  filterFeed,
  findCreators,
  getFeed,
  searchInspiration,
} from "@/lib/feed";
import { useSession } from "@/lib/session";

type FeedState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; items: FeedItem[] };
type CreatorsState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; creators: Creator[] };
const CREATOR_SEARCH_DELAY_MS = 300;
// Inspiration has no pieces for sale, so nothing in it can be saved to the Shop's Saved.
const NO_SAVED = new Set<string>();


/** P7: For you, Following, Your uploads and Saved, filtered by type. D2: search for creators, posts and pieces. */
export default function Inspiration() {
  const userId = useSession().session?.user.id;
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [tab, setTab] = useState<FeedTab>("for_you");
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [feed, setFeed] = useState<FeedState>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [creatorQuery, setCreatorQuery] = useState("");
  const [creators, setCreators] = useState<CreatorsState>({ status: "loading" });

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
    const timer = setTimeout(() => {
      findCreators(creatorQuery).then((result) => {
        if (current) {
          setCreators(result.ok ? { status: "loaded", creators: result.value } : { status: "error", message: result.message });
        }
      });
    }, CREATOR_SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [creatorQuery]);

  function chooseTab(next: FeedTab) {
    setTab(next);
    setQuery("");
    setSearched("");
  }

  const items = feed.status === "loaded" ? filterFeed(feed.items, filter) : [];

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        {userId ? (
          <View style={styles.titleRow}>
            <Pressable accessibilityRole="button" onPress={() => router.push("/capture")} style={[styles.sell, isWide ? styles.sellWide : styles.sellPhone]}>
              <Icon name="video" size={18} color={colors.surface} />
              <Text style={styles.sellLabel} numberOfLines={2}>
                Sell your wardrobe in one upload
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push("/new-post")} style={styles.newPost}>
              <Text style={styles.newPostLabel}>New post</Text>
            </Pressable>
          </View>
        ) : null}
        <CampaignBanner />
        <View style={styles.creators}>
          <SectionHeading plain="Popular" italic="creators" />
          <SearchField label="Search creators" value={creatorQuery} onChangeText={setCreatorQuery} />
          {creators.status === "error" ? <FormError message={creators.message} /> : null}
          {creators.status === "loaded" && creators.creators.length > 0 ? <CreatorRow creators={creators.creators} namesOnPhoto /> : null}
          {creators.status === "loaded" && creators.creators.length === 0 ? (
            <Text style={styles.empty}>{creatorQuery.trim() ? "No creators with that name yet." : "Creators appear here once they post."}</Text>
          ) : null}
        </View>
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
        <SearchField label="Search inspiration" value={query} onChangeText={setQuery} onSubmit={() => setSearched(query.trim())} />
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {FEED_FILTERS.map((option) => (
            <Chip key={option.filter} label={option.label} selected={filter === option.filter} onPress={() => setFilter(option.filter)} />
          ))}
        </ScrollView>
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
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sell: {
    minHeight: 46,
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
    paddingHorizontal: 24,
  },
  sellLabel: {
    flexShrink: 1,
    textAlign: "center",
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.surface,
  },
  newPost: {
    minHeight: 46,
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
