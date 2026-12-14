import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icon";
import { SaveButton } from "@/components/save-button";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import type { FeedItem } from "@/lib/feed";
import { formatPrice, photoUrl } from "@/lib/listings";
import { packMosaic, type Span } from "@/lib/mosaic";
import { formatDuration, POST_KIND_LABELS, postPhotoUrl, type PostSummary, videoThumbnailUrl } from "@/lib/posts";

type FeedMosaicProps = { items: FeedItem[]; savedIds: Set<string>; onToggleSave: (listingId: string) => void };

const GAP = 10;
const CAPTION_HEIGHT = 52;
// Before the grid has been measured, guess from the screen: the sidebar on wide screens, the page's side padding on phones.
const SIDEBAR_GUESS = 120;
const PADDING_GUESS = 32;

function spanFor(item: FeedItem): Span {
  if (item.type === "listing") {
    return { width: 1, height: 2 };
  }
  switch (item.post.kind) {
    case "long_video":
    case "article":
    case "guide":
      return { width: 2, height: 2 };
    case "short_video":
    case "audio":
      return { width: 1, height: 2 };
    default:
      return { width: 1, height: 1 };
  }
}

/** Home's taste of Inspiration, as in the prototype: tiles of different sizes fitted together, 3 across on phones and 6 on wide screens. */
export function FeedMosaic({ items, savedIds, onToggleSave }: FeedMosaicProps) {
  const screenWidth = useWindowDimensions().width;
  const [measured, setMeasured] = useState<number | null>(null);
  const isWide = screenWidth >= WIDE_SCREEN;
  const width = measured ?? screenWidth - PADDING_GUESS - (isWide ? SIDEBAR_GUESS : 0);
  const columns = isWide ? 6 : 3;
  const cell = (width - GAP * (columns - 1)) / columns;
  const spans = items.map(spanFor);
  const places = packMosaic(spans, columns);
  const rows = places.reduce((most, place, index) => Math.max(most, place.row + spans[index].height), 0);

  return (
    <View
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      style={{ height: rows * cell + Math.max(rows - 1, 0) * GAP }}
    >
      {items.map((item, index) => {
        const { column, row } = places[index];
        const span = { width: Math.min(spans[index].width, columns), height: spans[index].height };
        const box = {
          left: column * (cell + GAP),
          top: row * (cell + GAP),
          width: span.width * cell + (span.width - 1) * GAP,
          height: span.height * cell + (span.height - 1) * GAP,
        };
        return (
          <View key={item.type === "post" ? item.post.id : item.listing.id} style={[styles.tile, box]}>
            {item.type === "post" ? (
              <PostTile post={item.post} wide={span.width > 1} />
            ) : (
              <>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`${item.listing.title}, ${item.listing.price_pence === null ? "" : formatPrice(item.listing.price_pence)}`}
                  onPress={() => router.push(`/listing/${item.listing.id}`)}
                  style={styles.fill}
                >
                  {item.listing.front_photo_path ? (
                    <Image source={photoUrl(item.listing.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
                  ) : null}
                  {item.listing.price_pence === null ? null : <Text style={styles.pill}>{formatPrice(item.listing.price_pence)}</Text>}
                </Pressable>
                <SaveButton title={item.listing.title} saved={savedIds.has(item.listing.id)} onPress={() => onToggleSave(item.listing.id)} />
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

function PostTile({ post, wide }: { post: PostSummary; wide: boolean }) {
  const cover = [...post.post_media].sort((a, b) => a.position - b.position)[0];
  const video = post.post_videos;
  const duration = video?.duration_seconds ? formatDuration(video.duration_seconds) : null;
  const words = post.title ?? (post.kind === "images" || post.kind === "audio" ? post.caption : post.body);
  const open = () => router.push(`/post/${post.id}`);
  const label = post.title ?? `Post by ${post.author?.display_name ?? "someone"}`;

  if (video?.kind === "video" && video.playback_id) {
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={open} style={styles.fill}>
        <View style={styles.media}>
          <Image source={videoThumbnailUrl(video.playback_id)} contentFit="cover" style={StyleSheet.absoluteFill} />
          {duration ? <Duration text={duration} /> : null}
        </View>
        {wide ? <Caption title={words} post={post} /> : null}
      </Pressable>
    );
  }
  if (post.kind === "images" && cover) {
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={open} style={[styles.fill, styles.media]}>
        <Image source={postPhotoUrl(cover.path)} contentFit="cover" style={StyleSheet.absoluteFill} />
        {post.caption ? (
          <Text style={styles.overlay} numberOfLines={3}>
            {post.caption}
          </Text>
        ) : null}
      </Pressable>
    );
  }
  if (post.kind === "audio") {
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={open} style={[styles.fill, styles.audio]}>
        <View style={styles.playRow}>
          <View style={styles.play}>
            <Icon name="play" size={16} color={colors.ink} filled />
          </View>
          {duration ? <Text style={styles.small}>{duration}</Text> : null}
        </View>
        {words ? (
          <Text style={styles.audioTitle} numberOfLines={4}>
            {words}
          </Text>
        ) : null}
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={open} style={[styles.fill, styles.text, post.kind === "article" && styles.article]}>
      <Text style={styles.kind}>{POST_KIND_LABELS[post.kind]}</Text>
      {post.title ? (
        <Text style={styles.title} numberOfLines={3}>
          {post.title}
        </Text>
      ) : null}
      {post.body ? (
        <Text style={styles.excerpt} numberOfLines={3}>
          {post.body}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Duration({ text }: { text: string }) {
  return (
    <View style={styles.duration}>
      <Icon name="play" size={10} color={colors.ink} filled />
      <Text style={styles.small}>{text}</Text>
    </View>
  );
}

function Caption({ title, post }: { title: string | null; post: PostSummary }) {
  return (
    <View style={styles.caption}>
      {title ? (
        <Text style={styles.captionTitle} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      {post.author ? (
        <View style={styles.author}>
          <Avatar path={post.author.avatar_path} name={post.author.display_name} size={20} />
          <Text style={styles.small} numberOfLines={1}>
            {post.author.display_name}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    position: "absolute",
  },
  fill: {
    flex: 1,
    borderRadius: radius.input,
    overflow: "hidden",
  },
  media: {
    flex: 1,
    borderRadius: radius.input,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  pill: {
    position: "absolute",
    left: 8,
    bottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.photoPill,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  duration: {
    position: "absolute",
    left: 8,
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.photoPill,
  },
  overlay: {
    position: "absolute",
    left: 9,
    right: 9,
    bottom: 8,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.background,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 6,
  },
  caption: {
    height: CAPTION_HEIGHT,
    justifyContent: "flex-end",
    gap: 6,
  },
  captionTitle: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  small: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  audio: {
    justifyContent: "space-between",
    padding: 12,
    backgroundColor: colors.lilac,
  },
  playRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  play: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  audioTitle: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 17,
    color: colors.ink,
  },
  text: {
    justifyContent: "center",
    gap: 8,
    padding: 16,
    backgroundColor: colors.placeholder,
  },
  article: {
    backgroundColor: colors.sage,
  },
  kind: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 26,
    lineHeight: 28,
    color: colors.ink,
  },
  excerpt: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.ink,
  },
});
