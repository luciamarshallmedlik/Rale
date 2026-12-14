import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { type Campaign, campaignImageUrl, getRunningCampaign } from "@/lib/campaigns";
import { photoUrl } from "@/lib/listings";
import { postPhotoUrl, videoThumbnailUrl } from "@/lib/posts";

/** P8: the running campaign, pinned to the top of Home and Inspiration, as in the prototype. Shows nothing if none is running. */
export function CampaignBanner() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);

  useEffect(() => {
    let current = true;
    getRunningCampaign().then((result) => {
      if (!current) {
        return;
      }
      if (!result.ok) {
        console.error("The campaign banner couldn't load", result.message);
        return;
      }
      setCampaign(result.value);
    });
    return () => {
      current = false;
    };
  }, []);

  if (!campaign) {
    return null;
  }
  const images = [campaignImageUrl(campaign.image_path), ...campaign.items.flatMap(itemImage)].slice(0, 6);

  return (
    <View accessibilityLabel={`Campaign: ${campaign.title}`} style={styles.banner}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>
          {campaign.title}
        </Text>
        <Pressable accessibilityRole="link" onPress={() => router.push(`/campaign/${campaign.id}`)} style={styles.shop}>
          <Text style={styles.shopLabel}>Shop the campaign</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {images.map((uri) => (
          <Pressable key={uri} accessibilityRole="link" accessibilityLabel={campaign.title} onPress={() => router.push(`/campaign/${campaign.id}`)}>
            <Image source={uri} style={styles.image} contentFit="cover" />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function itemImage(item: Campaign["items"][number]): string[] {
  if (item.type === "listing") {
    return item.listing.front_photo_path ? [photoUrl(item.listing.front_photo_path)] : [];
  }
  const first = [...item.post.post_media].sort((a, b) => a.position - b.position)[0];
  const playbackId = item.post.post_videos?.kind === "video" ? item.post.post_videos.playback_id : null;
  return first ? [postPhotoUrl(first.path)] : playbackId ? [videoThumbnailUrl(playbackId)] : [];
}

const styles = StyleSheet.create({
  banner: {
    gap: 12,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    flex: 1,
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 36,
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
  row: {
    gap: 12,
  },
  image: {
    width: 150,
    aspectRatio: 3 / 4,
    borderRadius: radius.input,
    backgroundColor: colors.placeholder,
  },
});
