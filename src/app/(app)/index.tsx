import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CampaignBanner } from "@/components/campaign-banner";
import { CreatorRow } from "@/components/creator-row";
import { FeedMosaic } from "@/components/feed-mosaic";
import { FittingInvite } from "@/components/fitting-invite";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/section-heading";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { type Creator, creatorsIn, type FeedItem, getFeed } from "@/lib/feed";
import { photoUrl } from "@/lib/listings";
import { getOccasionCovers, getOccasions, type Occasion } from "@/lib/occasions";
import { useSavedIds } from "@/lib/saved";
import { useSession } from "@/lib/session";

type HomeState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; feed: FeedItem[]; occasions: Occasion[]; covers: Record<string, string[]> };

const PREVIEW_SIZE = 12;
const NO_OCCASIONS = { ok: true as const, value: [] };

async function loadOccasions(userId: string | undefined) {
  const occasions = userId ? await getOccasions() : NO_OCCASIONS;
  if (!occasions.ok) {
    return occasions;
  }
  const covers = await getOccasionCovers(occasions.value);
  return covers.ok ? { ok: true as const, value: { occasions: occasions.value, covers: covers.value } } : covers;
}

/** Home, as in the prototype: the campaign, creators for you, my occasions and a taste of Inspiration. W1: the Fitting invitation. */
export default function Home() {
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<HomeState>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getFeed("for_you", userId), loadOccasions(userId)]).then(([feed, occasions]) => {
        if (!current) {
          return;
        }
        if (!feed.ok) {
          setState({ status: "error", message: feed.message });
          return;
        }
        if (!occasions.ok) {
          setState({ status: "error", message: occasions.message });
          return;
        }
        setState({ status: "loaded", feed: feed.value, ...occasions.value });
      });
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
        {userId ? <FittingInvite /> : null}
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" ? (
          <>
            <Creators creators={creatorsIn(state.feed, userId)} />
            {userId ? <Occasions occasions={state.occasions} covers={state.covers} /> : null}
            <View style={styles.section}>
              <SectionHeading plain="Inspiration" action={<TextLink label="See all" onPress={() => router.push("/inspiration")} />} />
              <FormError message={saveError} />
              {state.feed.length > 0 ? (
                <FeedMosaic items={state.feed.slice(0, PREVIEW_SIZE)} savedIds={savedIds} onToggleSave={toggleSave} />
              ) : (
                <Text style={styles.muted}>Nothing here yet. Check back soon.</Text>
              )}
            </View>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

function Creators({ creators }: { creators: Creator[] }) {
  if (creators.length === 0) {
    return null;
  }
  return (
    <View style={styles.section}>
      <SectionHeading plain="Creators" italic="for you" action={<TextLink label="Explore creators" onPress={() => router.push("/inspiration")} />} />
      <CreatorRow creators={creators} />
    </View>
  );
}

function Occasions({ occasions, covers }: { occasions: Occasion[]; covers: Record<string, string[]> }) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
    <View style={[styles.band, isWide ? styles.bandWide : styles.bandPhone]}>
      <SectionHeading
        plain="Your"
        italic="occasions"
        action={
          <Pressable accessibilityRole="link" onPress={() => router.push("/shop")} style={styles.shop}>
            <Text style={styles.shopLabel}>Shop</Text>
          </Pressable>
        }
      />
      {occasions.length === 0 ? (
        <Text style={styles.bandText}>Save a search in the Shop as an occasion, like Work or a wedding, and it appears here.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
          {occasions.map((occasion) => (
            <OccasionTile key={occasion.id} occasion={occasion} photos={covers[occasion.id] ?? []} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function OccasionTile({ occasion, photos }: { occasion: Occasion; photos: string[] }) {
  const [main, ...side] = photos;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={occasion.name}
      onPress={() => router.push({ pathname: "/shop", params: { occasion: occasion.id } })}
      style={styles.tile}
    >
      <View style={styles.collage}>
        <View style={styles.collageMain}>{main ? <Image source={photoUrl(main)} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}</View>
        <View style={styles.collageSide}>
          {[0, 1].map((index) => (
            <View key={index} style={styles.collageSmall}>
              {side[index] ? <Image source={photoUrl(side[index])} contentFit="cover" style={StyleSheet.absoluteFill} /> : null}
            </View>
          ))}
        </View>
      </View>
      <Text style={styles.tileName} numberOfLines={2}>
        {occasion.name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 40,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  section: {
    gap: 14,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
  band: {
    gap: 14,
    paddingVertical: 24,
    backgroundColor: colors.sage,
  },
  bandPhone: {
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  bandWide: {
    paddingHorizontal: 28,
    borderRadius: 24,
  },
  bandText: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  shop: {
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  shopLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.background,
  },
  tiles: {
    gap: 12,
  },
  tile: {
    width: 200,
    gap: 8,
  },
  collage: {
    flexDirection: "row",
    gap: 3,
    aspectRatio: 4 / 3,
    borderRadius: radius.input,
    overflow: "hidden",
  },
  collageMain: {
    flex: 2,
    backgroundColor: colors.placeholder,
  },
  collageSide: {
    flex: 1,
    gap: 3,
  },
  collageSmall: {
    flex: 1,
    backgroundColor: colors.placeholder,
  },
  tileName: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
