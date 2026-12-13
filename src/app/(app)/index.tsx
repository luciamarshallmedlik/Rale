import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { CampaignBanner } from "@/components/campaign-banner";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { type Creator, creatorsIn, type FeedItem, getFeed } from "@/lib/feed";
import { getOccasions, type Occasion } from "@/lib/occasions";
import { useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type HomeState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; feed: FeedItem[]; occasions: Occasion[] };

const PREVIEW_SIZE = 8;

/** Home, as in the prototype: the campaign, creators for you, my occasions and a taste of Inspiration. */
export default function Home() {
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<HomeState>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getFeed("for_you", userId), userId ? getOccasions() : Promise.resolve({ ok: true as const, value: [] })]).then(
        ([feed, occasions]) => {
          if (!current) {
            return;
          }
          if (!feed.ok || !occasions.ok) {
            setState({ status: "error", message: !feed.ok ? feed.message : !occasions.ok ? occasions.message : "" });
            return;
          }
          setState({ status: "loaded", feed: feed.value, occasions: occasions.value });
        },
      );
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <CampaignBanner />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" ? (
          <>
            <Creators creators={creatorsIn(state.feed, userId)} />
            {userId ? <Occasions occasions={state.occasions} /> : null}
            <View style={styles.headingRow}>
              <Heading plain="" italic="Inspiration" />
              <Pressable accessibilityRole="link" onPress={() => router.push("/inspiration")}>
                <Text style={styles.link}>See all</Text>
              </Pressable>
            </View>
            <FormError message={saveError} />
            {state.feed.length > 0 ? (
              <FeedGrid items={state.feed.slice(0, PREVIEW_SIZE)} savedIds={savedIds} onToggleSave={toggleSave} />
            ) : (
              <Text style={styles.muted}>Nothing here yet. Check back soon.</Text>
            )}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function Creators({ creators }: { creators: Creator[] }) {
  if (creators.length === 0) {
    return null;
  }
  return (
    <View style={styles.section}>
      <Heading plain="Creators " italic="for you" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.creators}>
        {creators.map((creator) => (
          <Pressable
            key={creator.id}
            accessibilityRole="link"
            accessibilityLabel={creator.display_name}
            onPress={() => router.push(`/profile/${creator.username}`)}
            style={styles.creator}
          >
            <Avatar path={creator.avatar_path} name={creator.display_name} size={72} />
            <Text style={styles.creatorName} numberOfLines={1}>
              {creator.display_name}
            </Text>
            {creator.style_tags[0] ? <Text style={styles.muted}>{creator.style_tags[0]}</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Occasions({ occasions }: { occasions: Occasion[] }) {
  return (
    <View style={styles.section}>
      <Heading plain="Your " italic="occasions" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        <Pill label="Shop" onPress={() => router.push("/shop")} />
        {occasions.map((occasion) => (
          <Pill key={occasion.id} label={occasion.name} onPress={() => router.push({ pathname: "/shop", params: { occasion: occasion.id } })} />
        ))}
      </ScrollView>
    </View>
  );
}

function Pill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.pill}>
      <Text style={styles.pillLabel}>{label}</Text>
    </Pressable>
  );
}

function Heading({ plain, italic }: { plain: string; italic: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {plain}
      <Text style={styles.headingItalic}>{italic}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 24,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  section: {
    gap: 12,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 26,
    color: colors.ink,
  },
  headingItalic: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  creators: {
    gap: 16,
  },
  creator: {
    width: 84,
    alignItems: "center",
    gap: 4,
  },
  creatorName: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  pills: {
    gap: 8,
  },
  pill: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.chipLine,
    backgroundColor: colors.surface,
  },
  pillLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
