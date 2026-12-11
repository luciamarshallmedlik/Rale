import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { colors, fonts, radius } from "@/constants/theme";
import { POST_KIND_LABELS, postPhotoUrl, type PostSummary } from "@/lib/posts";

/** A post in a grid, as in the prototype's Inspiration feed: photo posts lead with the photo, articles and guides with their title. */
export function PostCard({ post }: { post: PostSummary }) {
  const photos = [...post.post_media].sort((a, b) => a.position - b.position);
  const cover = photos[0];
  const words = post.kind === "images" ? post.caption : post.body;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={post.title ?? `Post by ${post.author?.display_name ?? "someone"}`}
      onPress={() => router.push(`/post/${post.id}`)}
      style={styles.card}
    >
      {post.kind === "images" && cover ? (
        <Image source={postPhotoUrl(cover.path)} style={styles.photo} contentFit="cover" />
      ) : (
        <View style={styles.text}>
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
  photo: {
    aspectRatio: 4 / 5,
    borderRadius: radius.photo,
    backgroundColor: colors.placeholder,
  },
  text: {
    gap: 6,
    padding: 14,
    borderRadius: radius.photo,
    backgroundColor: colors.surface,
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
