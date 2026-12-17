import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import { formatDuration, POST_KIND_LABELS, postPhotoUrl, type PostSummary, videoThumbnailUrl } from "@/lib/posts";

/**
 * A post in a grid, as in the prototype's Inspiration feed: photo and video posts lead with a picture, the rest with their title.
 * With `fill`, the picture or text box grows to fill the height it's given, so a column of the feed ends level with the next.
 */
export function PostCard({ post, fill = false, withAuthor = true }: { post: PostSummary; fill?: boolean; withAuthor?: boolean }) {
  const shape = fill ? styles.fill : styles.portrait;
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
      style={[styles.card, fill && styles.fill]}
    >
      {post.kind === "images" && cover ? (
        <Image source={postPhotoUrl(cover.path)} style={[styles.photo, shape]} contentFit="cover" />
      ) : video?.kind === "video" && video.playback_id ? (
        <View style={fill && styles.fill}>
          <Image
            source={videoThumbnailUrl(video.playback_id)}
            style={[styles.photo, fill ? styles.fill : post.kind === "long_video" ? styles.landscape : styles.portrait]}
            contentFit="cover"
          />
          {duration ? (
            <View style={styles.badge}>
              <Icon name="play" size={10} color={colors.ink} filled />
              <Text style={styles.badgeLabel}>{duration}</Text>
            </View>
          ) : null}
        </View>
      ) : post.kind === "audio" ? (
        <View style={[styles.audioWrap, fill && styles.fill]}>
          <View style={[styles.audio, fill ? styles.fill : styles.audioShape]}>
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
        <View style={[styles.text, post.kind === "article" && styles.article, fill && styles.fill]}>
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
      {withAuthor && post.author ? (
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
  audioShape: {
    aspectRatio: 4 / 3,
  },
  audio: {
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
  portrait: {
    aspectRatio: 4 / 5,
  },
  fill: {
    flex: 1,
  },
  photo: {
    borderRadius: radius.input,
    backgroundColor: colors.placeholder,
  },
  // In the feed's full rows: a short video is twice a card's size (the same shape, 4:5), a long video is twice as wide
  // but one card tall.
  landscape: {
    aspectRatio: 8 / 5,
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
