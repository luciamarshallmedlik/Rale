import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import { formatDuration, POST_KIND_LABELS, postPhotoUrl, type PostSummary, videoThumbnailUrl } from "@/lib/posts";

/** A post in a grid, as in the prototype's Inspiration feed: photo and video posts lead with a picture, the rest with their title. */
export function PostCard({ post }: { post: PostSummary }) {
  const photos = [...post.post_media].sort((a, b) => a.position - b.position);
  const cover = photos[0];
  const words = post.kind === "images" || post.kind === "audio" ? post.caption : post.body;
  const video = post.post_videos;
  const duration = video?.duration_seconds ? formatDuration(video.duration_seconds) : null;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={post.title ?? `Post by ${post.author?.display_name ?? "someone"}`}
      onPress={() => router.push(`/post/${post.id}`)}
      style={styles.card}
    >
      {post.kind === "images" && cover ? (
        <Image source={postPhotoUrl(cover.path)} style={styles.photo} contentFit="cover" />
      ) : video?.kind === "video" && video.playback_id ? (
        <View>
          <Image source={videoThumbnailUrl(video.playback_id)} style={[styles.photo, post.kind === "long_video" && styles.landscape]} contentFit="cover" />
          {duration ? (
            <View style={styles.badge}>
              <Icon name="play" size={10} color={colors.ink} filled />
              <Text style={styles.badgeLabel}>{duration}</Text>
            </View>
          ) : null}
        </View>
      ) : post.kind === "audio" ? (
        <View style={styles.audioWrap}>
          <View style={styles.audio}>
            <View style={styles.play}>
              <Icon name="play" size={16} color={colors.ink} filled />
            </View>
            {duration ? <Text style={styles.badgeLabel}>{duration}</Text> : null}
          </View>
          {words ? (
            <Text style={styles.audioTitle} numberOfLines={3}>
              {words}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={[styles.text, post.kind === "article" && styles.article]}>
          <Text style={styles.kind}>{POST_KIND_LABELS[post.kind]}</Text>
          {post.title ? <Text style={styles.title}>{post.title}</Text> : null}
          {words ? (
            <Text style={styles.excerpt} numberOfLines={3}>
              {words}
            </Text>
          ) : null}
          {photos.length > 0 ? (
            <View style={styles.thumbs}>
              {photos.slice(0, 3).map((photo) => (
                <Image key={photo.path} source={postPhotoUrl(photo.path)} style={styles.thumb} contentFit="cover" />
              ))}
            </View>
          ) : null}
        </View>
      )}
      {post.author ? (
        <View style={styles.author}>
          <Avatar path={post.author.avatar_path} name={post.author.display_name} size={20} />
          <Text style={styles.authorName} numberOfLines={1}>
            {post.author.display_name}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
  },
  badge: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.photoPill,
  },
  badgeLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
  audioWrap: {
    gap: 8,
  },
  audio: {
    aspectRatio: 4 / 3,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: radius.input,
    backgroundColor: colors.lilac,
  },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
  },
  audioTitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  article: {
    backgroundColor: colors.sage,
  },
  photo: {
    aspectRatio: 4 / 5,
    borderRadius: radius.input,
    backgroundColor: colors.placeholder,
  },
  // Long videos are filmed sideways and span the feed's width.
  landscape: {
    aspectRatio: 16 / 9,
  },
  text: {
    gap: 6,
    padding: 14,
    borderRadius: radius.input,
    backgroundColor: colors.placeholder,
  },
  kind: {
    fontFamily: fonts.body,
    fontSize: 11,
    textTransform: "uppercase",
    color: colors.muted,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    lineHeight: 25,
    color: colors.ink,
  },
  excerpt: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  thumbs: {
    flexDirection: "row",
    gap: 4,
  },
  thumb: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: radius.small,
    backgroundColor: colors.placeholder,
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  authorName: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
  },
});
