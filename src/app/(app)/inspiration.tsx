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
// With no uploads yet, New post sits this far down the screen, about the middle of the space under the filters.
const MIDDLE_OF_EMPTY_SPACE = 0.16;

/** P7: For you, Following, Your uploads and Saved under the search, then creators (opening the full list), Following, Your uploads and Saved, filtered by type. D2: search posts. W1: the Fitting invitation. */
export default function Inspiration() {
  const userId = useSession().session?.user.id;
  const { width, height } = useWindowDimensions();
  const isWide = width >= WIDE_SCREEN;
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
    />
  );
  const filterChips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {FEED_FILTERS.map((option) => (
        <Chip key={option.filter} label={option.label} selected={filter === option.filter} onPress={() => setFilter(option.filter)} />
      ))}
    </ScrollView>
  );

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.content, isWide && styles.contentWide]}>
        {searchField}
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
        <CampaignBanner />
        {/* Creators belongs with the feeds of other people's posts, not my own uploads or saves. */}
        {creators.length > 0 && (tab === "for_you" || tab === "following") ? (
          <View style={styles.creators}>
            <Pressable accessibilityRole="link" accessibilityLabel="All creators" onPress={() => router.push("/creators")} style={styles.creatorsLink}>
              <SectionHeading plain="Creators" />
              <Icon name="arrowRight" size={20} color={colors.ink} />
            </Pressable>
            <CreatorRow creators={creators} />
          </View>
        ) : null}
        {filterChips}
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
        {tab === "uploads" && !searched ? (
          // With no posts yet it sits in the middle of the empty space; with posts, at the top of them.
          <View style={feed.status === "loaded" && items.length === 0 && { paddingTop: height * MIDDLE_OF_EMPTY_SPACE }}>
          <Pressable accessibilityRole="button" accessibilityLabel="New post" onPress={() => router.push("/new-post")} style={styles.newPost}>
            <View style={styles.newPostPlus}>
              <Icon name="plus" size={20} color={colors.ink} />
            </View>
            <Text style={styles.newPostText}>New post</Text>
          </Pressable>
          </View>
        ) : null}
        {feed.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {feed.status === "error" ? <FormError message={feed.message} /> : null}
        {feed.status === "loaded" && items.length === 0 && (searched || emptyMessage(tab, filter)) ? (
          <Text style={styles.empty}>{searched ? "Nothing matches that search yet." : emptyMessage(tab, filter)}</Text>
        ) : null}
        {items.length > 0 ? <FeedGrid items={items} savedIds={NO_SAVED} onToggleSave={() => undefined} /> : null}
      </View>
    </ScrollView>
  );
}

/** Your uploads with nothing in it says nothing: the New post button is there instead. */
function emptyMessage(tab: FeedTab, filter: FeedFilter): string | null {
  if (filter !== "all") {
    return "Nothing of this kind here yet.";
  }
  switch (tab) {
    case "following":
      return "Follow people to see their posts here.";
    case "uploads":
      return null;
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
    paddingTop: 20,
    paddingBottom: 32,
  },
  contentWide: widePage,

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
  // An olive plus with New post under it, in the middle of where my posts show.
  newPost: {
    alignSelf: "center",
    alignItems: "center",
    gap: 10,
    paddingVertical: 24,
  },
  newPostPlus: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  newPostText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  creatorsLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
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
