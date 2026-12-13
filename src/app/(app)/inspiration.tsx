import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { CampaignBanner } from "@/components/campaign-banner";
import { Chip } from "@/components/chip";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { FEED_FILTERS, FEED_TABS, type FeedFilter, type FeedItem, type FeedTab, filterFeed, getFeed } from "@/lib/feed";
import { useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type FeedState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; items: FeedItem[] };

const COMING_SOON: FeedFilter[] = ["long_video", "short_video", "audio"];

/** P7: For you, Following, Your uploads and Saved, filtered by type. */
export default function Inspiration() {
  const userId = useSession().session?.user.id;
  const [tab, setTab] = useState<FeedTab>("for_you");
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [feed, setFeed] = useState<FeedState>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      let current = true;
      setFeed({ status: "loading" });
      getFeed(tab, userId).then((result) => {
        if (current) {
          setFeed(result.ok ? { status: "loaded", items: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, [tab, userId]),
  );

  const items = feed.status === "loaded" ? filterFeed(feed.items, filter) : [];

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            Inspiration
          </Text>
          {userId ? (
            <Pressable accessibilityRole="button" onPress={() => router.push("/new-post")} style={styles.newPost}>
              <Text style={styles.newPostLabel}>New post</Text>
            </Pressable>
          ) : null}
        </View>
        <CampaignBanner />
        <View accessibilityRole="tablist" style={styles.tabs}>
          {FEED_TABS.map((option) => (
            <Pressable
              key={option.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === option.tab }}
              onPress={() => setTab(option.tab)}
              style={[styles.tab, tab === option.tab && styles.tabSelected]}
            >
              <Text style={styles.tabLabel}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {FEED_FILTERS.map((option) => (
            <Chip key={option.filter} label={option.label} selected={filter === option.filter} onPress={() => setFilter(option.filter)} />
          ))}
        </ScrollView>
        <FormError message={saveError} />
        {feed.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {feed.status === "error" ? <FormError message={feed.message} /> : null}
        {feed.status === "loaded" && items.length === 0 ? <Text style={styles.empty}>{emptyMessage(tab, filter)}</Text> : null}
        {items.length > 0 ? <FeedGrid items={items} savedIds={savedIds} onToggleSave={toggleSave} /> : null}
      </View>
    </ScrollView>
  );
}

function emptyMessage(tab: FeedTab, filter: FeedFilter): string {
  if (COMING_SOON.includes(filter)) {
    return "Video and audio posts are coming soon.";
  }
  switch (tab) {
    case "following":
      return "Follow people to see their posts and pieces here.";
    case "uploads":
      return "Your posts and listings will appear here.";
    case "saved":
      return "Posts you save to References and pieces you save appear here.";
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
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    color: colors.ink,
  },
  newPost: {
    minHeight: 38,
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
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tab: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabSelected: {
    borderBottomColor: colors.ink,
  },
  tabLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  filters: {
    gap: 8,
  },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
});
