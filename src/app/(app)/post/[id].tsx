import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { LikeButton } from "@/components/like-button";
import { PageHeader } from "@/components/page-header";
import { PostComments } from "@/components/post-comments";
import { SaveToReferences } from "@/components/save-to-references";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { recordQuickSkip } from "@/lib/feed";
import { getPostCounts, type PostCounts } from "@/lib/comments";
import { formatPrice, photoUrl } from "@/lib/listings";
import { MediaPlayer } from "@/components/media-player";
import { deletePost, getPost, isLinkedListingSold, type LinkedListing, POST_KIND_LABELS, type PostDetail, postPhotoUrl } from "@/lib/posts";
import { isInReferences, removeFromReferences } from "@/lib/references";
import { useSession } from "@/lib/session";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; post: PostDetail | null; counts: PostCounts; inReferences: boolean };

const NO_COUNTS: PostCounts = { likes: 0, comments: 0, likedByMe: false };
const QUICK_SKIP_MS = 3000;
const NOT_SAVED = { ok: true, value: false } as const;

/** P1, P2 and P5: a post, with its photos, words, guide sections and linked pieces. */
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [likeError, setLikeError] = useState<string | null>(null);
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;

  useEffect(() => {
    let current = true;
    Promise.all([getPost(id), getPostCounts([id]), userId ? isInReferences(userId, id) : Promise.resolve(NOT_SAVED)]).then(
      ([post, counts, saved]) => {
        if (!current) {
          return;
        }
        if (!post.ok || !counts.ok || !saved.ok) {
          setState({ status: "error", message: !post.ok ? post.message : !counts.ok ? counts.message : !saved.ok ? saved.message : "" });
          return;
        }
        setState({ status: "loaded", post: post.value, counts: counts.value.get(id) ?? NO_COUNTS, inReferences: saved.value });
      },
    );
    return () => {
      current = false;
    };
  }, [id, userId]);

  if (state.status === "loading") {
    return <ActivityIndicator style={styles.centred} color={colors.ink} />;
  }
  if (state.status === "error" || !state.post) {
    return (
      <View style={styles.centred}>
        {state.status === "error" ? <FormError message={state.message} /> : <Text style={styles.text}>This post isn&apos;t available.</Text>}
      </View>
    );
  }
  const { post } = state;
  const isOwn = post.author_id === userId;
  const published = post.status === "published";
  const media = [...post.post_media].sort((a, b) => a.position - b.position);
  const looseListings = post.post_listings.filter((link) => link.section === null).sort((a, b) => a.position - b.position);
  const sections = [...post.guide_sections].sort((a, b) => a.position - b.position);

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={[styles.page, isWide && styles.pageWide]}>
      <View style={[styles.content, isWide && styles.contentWide]}>
        <BackButton />
        {!published ? (
          <Text style={styles.notice}>
            {post.status === "held"
              ? "The RALE team is taking a quick look before this goes live."
              : post.status === "processing"
                ? "Processing. We're getting your file ready, which usually takes a few minutes."
                : "Checking your post…"}
          </Text>
        ) : null}
        {post.kind !== "images" ? <Text style={styles.kind}>{POST_KIND_LABELS[post.kind]}</Text> : null}
        {post.title ? (
          <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>
            {post.title}
          </Text>
        ) : null}
        {post.kind === "guide" && post.body ? <Text style={styles.intro}>{post.body}</Text> : null}
        {post.author ? (
          <Pressable accessibilityRole="link" onPress={() => post.author && router.push(`/profile/${post.author.username}`)} style={styles.author}>
            <Avatar path={post.author.avatar_path} name={post.author.display_name} size={40} />
            <View>
              <Text style={styles.authorName}>{post.author.display_name}</Text>
              {post.style_tags.length > 0 ? <Text style={styles.muted}>{post.style_tags.join(" · ")}</Text> : null}
            </View>
          </Pressable>
        ) : null}
        {published && userId && !isOwn ? <QuickSkipTimer myId={userId} postId={post.id} /> : null}
        {published && userId && !isOwn ? (
          <ReferencesButton myId={userId} postId={post.id} initiallySaved={state.inReferences} />
        ) : null}
        {published ? <Photos paths={media.map((item) => item.path)} /> : null}
        {published && post.post_videos ? <MediaPlayer video={post.post_videos} /> : null}
        {published ? (
          <>
            <LikeButton myId={userId} postId={post.id} liked={state.counts.likedByMe} likes={state.counts.likes} onError={setLikeError} />
            <FormError message={likeError} />
          </>
        ) : null}
        {post.caption ? <Text style={styles.text}>{post.caption}</Text> : null}
        {post.kind === "article" && post.body ? <Text style={styles.article}>{post.body}</Text> : null}
        {sections.map((section) => (
          <View key={section.position} style={styles.section}>
            <Text style={styles.sectionHeading}>{section.heading}</Text>
            {section.body ? <Text style={styles.sectionText}>{section.body}</Text> : null}
            <LinkedPieces
              listings={post.post_listings
                .filter((link) => link.section === section.position)
                .sort((a, b) => a.position - b.position)
                .map((link) => link.listing)}
            />
          </View>
        ))}
        {looseListings.length > 0 ? (
          <>
            <Text style={styles.sectionHeading}>Shop the post</Text>
            <LinkedPieces listings={looseListings.map((link) => link.listing)} />
          </>
        ) : null}
        {published && !isWide ? (
          <View style={styles.commentsCard}>
            <PostComments postId={post.id} postAuthorId={post.author_id} myId={userId} />
          </View>
        ) : null}
        {isOwn ? <DeleteButton postId={post.id} /> : null}
        {!isOwn && published ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: "/report", params: { kind: "post", id: post.id, name: post.title ?? "this post" } })}
          >
            <Text style={styles.reportLink}>Report this post</Text>
          </Pressable>
        ) : null}
      </View>
      {published && isWide ? (
        <View style={[styles.commentsCard, styles.commentsAside]}>
          <PostComments postId={post.id} postAuthorId={post.author_id} myId={userId} />
        </View>
      ) : null}
      </View>
    </ScrollView>
  );
}

function Photos({ paths }: { paths: string[] }) {
  const width = Math.min(useWindowDimensions().width, 640) - 32;
  if (paths.length === 0) {
    return null;
  }
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.photos}>
      {paths.map((path, index) => (
        <Image
          key={path}
          source={postPhotoUrl(path)}
          accessibilityLabel={`Photo ${index + 1} of ${paths.length}`}
          style={[styles.photo, { width }]}
          contentFit="cover"
        />
      ))}
    </ScrollView>
  );
}

function LinkedPieces({ listings }: { listings: (LinkedListing | null)[] }) {
  return (
    <View style={styles.grid}>
      {listings.map((listing, index) =>
        listing ? (
          <Pressable key={listing.id} accessibilityRole="link" onPress={() => router.push(`/listing/${listing.id}`)} style={styles.tile}>
            <View style={styles.tilePhoto}>
              {listing.front_photo_path ? <Image source={photoUrl(listing.front_photo_path)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            </View>
            <View style={styles.tileRow}>
              <Text style={styles.tileTitle} numberOfLines={1}>
                {listing.title}
              </Text>
              <Text style={styles.tileTitle}>
                {isLinkedListingSold(listing) ? "Sold" : listing.price_pence === null ? "" : formatPrice(listing.price_pence)}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View key={`gone${index}`} style={styles.tile}>
            <View style={styles.tilePhoto} />
            <Text style={styles.tileTitle}>Sold</Text>
          </View>
        ),
      )}
    </View>
  );
}

/** P7: leaving a post within a few seconds of opening it is a quick skip. */
function QuickSkipTimer({ myId, postId }: { myId: string; postId: string }) {
  useEffect(() => {
    const openedAt = Date.now();
    return () => {
      if (Date.now() - openedAt < QUICK_SKIP_MS) {
        recordQuickSkip(myId, postId);
      }
    };
  }, [myId, postId]);
  return null;
}

function ReferencesButton({ myId, postId, initiallySaved }: { myId: string; postId: string; initiallySaved: boolean }) {
  const [saved, setSaved] = useState(initiallySaved);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function press() {
    if (!saved) {
      return setAsking(true);
    }
    const result = await removeFromReferences(myId, postId);
    if (!result.ok) {
      return setError(result.message);
    }
    setSaved(false);
  }

  return (
    <View style={styles.referencesRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? "Remove from References" : "Save this post"}
        onPress={press}
        style={[styles.saveButton, saved && styles.saveButtonSaved]}
      >
        <Text style={styles.saveLabel}>{saved ? "Saved" : "Save"}</Text>
      </Pressable>
      <FormError message={error} />
      {asking ? <SaveToReferences myId={myId} postId={postId} onSaved={() => setSaved(true)} onClose={() => setAsking(false)} /> : null}
    </View>
  );
}

function DeleteButton({ postId }: { postId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    const result = await deletePost(postId);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    router.back();
  }

  return (
    <View style={styles.delete}>
      {confirming ? (
        <>
          <Text style={styles.text}>Delete this post? This can&apos;t be undone.</Text>
          <Button label="Delete post" onPress={remove} busy={busy} />
          <Button label="Cancel" variant="secondary" onPress={() => setConfirming(false)} />
        </>
      ) : (
        <Button label="Delete post" variant="secondary" onPress={() => setConfirming(true)} />
      )}
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centred: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  page: {
    width: "100%",
    maxWidth: 1240,
    alignSelf: "center",
  },
  pageWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 48,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  content: {
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 48,
  },
  contentWide: {
    flex: 1,
    maxWidth: 720,
    alignSelf: "flex-start",
    paddingHorizontal: 0,
    paddingBottom: 96,
  },
  commentsCard: {
    padding: 20,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  commentsAside: {
    width: 380,
    marginTop: 16,
  },
  notice: {
    padding: 12,
    borderRadius: radius.input,
    backgroundColor: colors.selected,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  kind: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 40,
    color: colors.ink,
  },
  titleWide: {
    fontSize: 60,
    lineHeight: 60,
  },
  intro: {
    fontFamily: fonts.body,
    fontSize: 19,
    lineHeight: 27,
    color: colors.muted,
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  authorName: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  photos: {
    borderRadius: radius.card,
  },
  photo: {
    aspectRatio: 4 / 5,
    borderRadius: radius.card,
    backgroundColor: colors.placeholder,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  article: {
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 29,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  section: {
    gap: 8,
    marginTop: 8,
  },
  sectionHeading: {
    marginTop: 8,
    fontFamily: fonts.body,
    fontSize: 18,
    textTransform: "uppercase",
    color: colors.ink,
  },
  sectionText: {
    fontFamily: fonts.serifItalic,
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 14,
    marginHorizontal: -5,
  },
  tile: {
    width: "50%",
    paddingHorizontal: 5,
  },
  tilePhoto: {
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  tileRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    marginTop: 6,
  },
  tileTitle: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  referencesRow: {
    gap: 6,
  },
  saveButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  saveButtonSaved: {
    borderColor: colors.highlight,
    backgroundColor: colors.highlight,
  },
  saveLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  delete: {
    gap: 10,
    marginTop: 12,
  },
  reportLink: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textDecorationLine: "underline",
  },
});
