import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { FeedGrid } from "@/components/feed-grid";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { type Campaign, campaignImageUrl, getCampaign } from "@/lib/campaigns";
import { useSavedIds } from "@/lib/saved";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; campaign: Campaign | null };

/** P8: a campaign's image and everything linked to it. */
export default function CampaignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const { savedIds, toggleSave, error: saveError } = useSavedIds();

  useEffect(() => {
    let current = true;
    getCampaign(id).then((result) => {
      if (current) {
        setState(result.ok ? { status: "loaded", campaign: result.value } : { status: "error", message: result.message });
      }
    });
    return () => {
      current = false;
    };
  }, [id]);

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.campaign ? <Text style={styles.text}>This campaign has ended.</Text> : null}
        {state.status === "loaded" && state.campaign ? (
          <>
            <Text accessibilityRole="header" style={styles.title}>
              {state.campaign.title}
            </Text>
            <Image source={campaignImageUrl(state.campaign.image_path)} style={styles.image} contentFit="cover" />
            <FormError message={saveError} />
            <FeedGrid items={state.campaign.items} savedIds={savedIds} onToggleSave={toggleSave} />
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 40,
    lineHeight: 42,
    color: colors.ink,
  },
  image: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: radius.card,
    backgroundColor: colors.placeholder,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
});
