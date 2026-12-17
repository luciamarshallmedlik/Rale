import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { LinkListings } from "@/components/link-listings";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import {
  formatDuration,
  type MediaFile,
  type NewPostKind,
  parseStyleTags,
  publishPost,
  uploadPostMedia,
  uploadPostPhoto,
} from "@/lib/posts";
import { useSession } from "@/lib/session";

const KINDS: NewPostKind[] = ["images", "video"];
const KIND_LABELS: Record<NewPostKind, string> = { images: "Photos", video: "Video" };
const MAX_PHOTOS = 10;

/** P1: post photos or a video of any length, with linked listings, a caption and style tags. */
export default function NewPostScreen() {
  const userId = useSession().session?.user.id;
  const startKind = useLocalSearchParams<{ kind?: string }>().kind;
  const [kind, setKind] = useState<NewPostKind>(KINDS.find((option) => option === startKind) ?? "images");
  const [photos, setPhotos] = useState<string[]>([]);
  const [media, setMedia] = useState<MediaFile | null>(null);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [listingIds, setListingIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<"held" | "processing" | null>(null);
  const isVideo = kind === "video";

  function chooseKind(option: NewPostKind) {
    setKind(option);
    setMedia(null);
    setError(null);
  }

  async function pickVideo() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"] });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) {
      return;
    }
    const seconds = asset.duration ? asset.duration / 1000 : null;
    setError(null);
    setMedia({ uri: asset.uri, file: asset.file ?? null, durationSeconds: seconds, name: asset.fileName ?? "Your video" });
  }

  async function pickPhotos() {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
    });
    if (!picked.canceled) {
      setPhotos([...photos, ...picked.assets.map((asset) => asset.uri)].slice(0, MAX_PHOTOS));
    }
  }

  async function post() {
    if (!userId) {
      return;
    }
    const problem = missing(kind, photos, media);
    if (problem) {
      return setError(problem);
    }
    setBusy(true);
    setError(null);
    const photoPaths: string[] = [];
    for (const uri of isVideo ? [] : photos) {
      const uploaded = await uploadPostPhoto(userId, uri);
      if (!uploaded.ok) {
        setBusy(false);
        return setError(uploaded.message);
      }
      photoPaths.push(uploaded.value);
    }
    let uploadId: string | null = null;
    if (isVideo && media) {
      const uploaded = await uploadPostMedia(media);
      if (!uploaded.ok) {
        setBusy(false);
        return setError(uploaded.message);
      }
      uploadId = uploaded.value;
    }
    const result = await publishPost({
      kind,
      uploadId,
      caption,
      title,
      styleTags: parseStyleTags(tags),
      photoPaths: isVideo ? [] : photoPaths,
      listingIds,
    });
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    if (result.value.outcome !== "published") {
      return setFinished(result.value.outcome);
    }
    router.replace(`/post/${result.value.postId}`);
  }

  if (finished) {
    return (
      <View style={styles.screen}>
        <PageHeader />
        <View style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            {finished === "held" ? "Nearly there" : "Processing"}
          </Text>
          <Text style={styles.text}>
            {finished === "held"
              ? "Your post needs a quick look from the RALE team before it goes live. We'll tell you in your inbox when it's up."
              : `We're getting your video ready. It usually takes a few minutes, and we'll tell you in your inbox when your post is live.`}
          </Text>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader showBack />
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          New post
        </Text>
        <View style={styles.chips}>
          {KINDS.map((option) => (
            <Chip key={option} label={KIND_LABELS[option]} selected={kind === option} onPress={() => chooseKind(option)} />
          ))}
        </View>

        {isVideo ? <TextField label="Title" value={title} onChangeText={setTitle} maxLength={150} /> : null}

        {isVideo ? (
          <>
            <Text style={styles.heading}>Video</Text>
            {media ? (
              <Text style={styles.text}>
                {media.name}
                {media.durationSeconds ? `, ${formatDuration(media.durationSeconds)}` : ""}
              </Text>
            ) : null}
            <Button label={media ? "Choose a different video" : "Choose a video"} variant="secondary" onPress={pickVideo} />
            <Text style={styles.muted}>Any length. Up to a minute shows as a short.</Text>
          </>
        ) : null}

        {isVideo ? null : <Text style={styles.heading}>Photos</Text>}
        {isVideo ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
          {photos.map((uri, index) => (
            <Pressable
              key={uri}
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${index + 1}`}
              onPress={() => setPhotos(photos.filter((_, at) => at !== index))}
            >
              <Image source={uri} style={styles.photo} contentFit="cover" />
            </Pressable>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Add photos" onPress={pickPhotos} style={[styles.photo, styles.addPhoto]}>
              <Text style={styles.plus}>+</Text>
            </Pressable>
          ) : null}
        </ScrollView>
        )}
        {photos.length > 0 && !isVideo ? <Text style={styles.muted}>Tap a photo to remove it.</Text> : null}

        <Text style={styles.heading}>Link pieces (optional)</Text>
        {userId ? <LinkListings userId={userId} selected={listingIds} onChange={setListingIds} /> : null}

        <TextField label="Caption (optional)" value={caption} onChangeText={setCaption} multiline maxLength={2200} />
        <TextField label="Style tags, separated by commas (optional)" value={tags} onChangeText={setTags} autoCapitalize="words" />
        <FormError message={error} />
        <Button label="Post" onPress={post} busy={busy} />
      </View>
    </ScrollView>
  );
}

function missing(kind: NewPostKind, photos: string[], media: MediaFile | null): string | null {
  if (kind === "video" && !media) {
    return "Choose a video to post.";
  }
  if (kind === "images" && photos.length === 0) {
    return "Add at least one photo.";
  }
  return null;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  title: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  heading: {
    marginTop: 8,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  photoRow: {
    gap: 10,
  },
  photo: {
    width: 96,
    aspectRatio: 3 / 4,
    borderRadius: radius.photo,
    backgroundColor: colors.placeholder,
  },
  addPhoto: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: "dashed",
  },
  plus: {
    fontFamily: fonts.body,
    fontSize: 28,
    color: colors.muted,
  },
});
