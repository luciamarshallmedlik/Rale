import { Image } from "expo-image";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { LinkListings } from "@/components/link-listings";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius } from "@/constants/theme";
import {
  formatDuration,
  type GuideSectionInput,
  MAX_VIDEO_SECONDS,
  type MediaFile,
  type NewPostKind,
  parseStyleTags,
  publishPost,
  uploadPostMedia,
  uploadPostPhoto,
} from "@/lib/posts";
import { useSession } from "@/lib/session";

const KINDS: NewPostKind[] = ["images", "video", "audio", "article", "guide"];
const KIND_LABELS: Record<NewPostKind, string> = { images: "Photos", video: "Video", audio: "Audio", article: "Article", guide: "Guide" };
const MAX_PHOTOS = 10;
const MAX_SECTIONS = 12;
const EMPTY_SECTION: GuideSectionInput = { heading: "", body: "", listingIds: [] };

/** P1 and P2: post photos, a video, audio, an article or a guide, with linked listings, a caption and style tags. */
export default function NewPostScreen() {
  const userId = useSession().session?.user.id;
  const startKind = useLocalSearchParams<{ kind?: string }>().kind;
  const [kind, setKind] = useState<NewPostKind>(KINDS.find((option) => option === startKind) ?? "images");
  const [photos, setPhotos] = useState<string[]>([]);
  const [media, setMedia] = useState<MediaFile | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [listingIds, setListingIds] = useState<string[]>([]);
  const [sections, setSections] = useState<GuideSectionInput[]>([EMPTY_SECTION]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<"held" | "processing" | null>(null);
  const isMedia = kind === "video" || kind === "audio";

  function chooseKind(option: NewPostKind) {
    setKind(option);
    setMedia(null);
    setError(null);
  }

  async function pickVideo() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], videoMaxDuration: MAX_VIDEO_SECONDS });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) {
      return;
    }
    const seconds = asset.duration ? asset.duration / 1000 : null;
    if (seconds && seconds > MAX_VIDEO_SECONDS) {
      return setError("Videos can be up to 10 minutes long.");
    }
    setError(null);
    setMedia({ uri: asset.uri, file: asset.file ?? null, durationSeconds: seconds, name: asset.fileName ?? "Your video" });
  }

  async function pickAudio() {
    const picked = await DocumentPicker.getDocumentAsync({ type: "audio/*", copyToCacheDirectory: true });
    const asset = picked.canceled ? null : picked.assets[0];
    if (asset) {
      setError(null);
      setMedia({ uri: asset.uri, file: asset.file ?? null, durationSeconds: null, name: asset.name });
    }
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

  function updateSection(index: number, changes: Partial<GuideSectionInput>) {
    setSections(sections.map((section, at) => (at === index ? { ...section, ...changes } : section)));
  }

  async function post() {
    if (!userId) {
      return;
    }
    const problem = missing(kind, photos, media, title, body, sections);
    if (problem) {
      return setError(problem);
    }
    setBusy(true);
    setError(null);
    const photoPaths: string[] = [];
    for (const uri of isMedia ? [] : photos) {
      const uploaded = await uploadPostPhoto(userId, uri);
      if (!uploaded.ok) {
        setBusy(false);
        return setError(uploaded.message);
      }
      photoPaths.push(uploaded.value);
    }
    let uploadId: string | null = null;
    if (isMedia && media) {
      const uploaded = await uploadPostMedia(kind, media);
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
      body,
      styleTags: parseStyleTags(tags),
      photoPaths: isMedia ? [] : photoPaths,
      listingIds,
      sections: kind === "guide" ? sections : [],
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
              : `We're getting your ${kind} ready. It usually takes a few minutes, and we'll tell you in your inbox when your post is live.`}
          </Text>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          New post
        </Text>
        <View style={styles.chips}>
          {KINDS.map((option) => (
            <Chip key={option} label={KIND_LABELS[option]} selected={kind === option} onPress={() => chooseKind(option)} />
          ))}
        </View>

        {kind !== "images" ? <TextField label="Title" value={title} onChangeText={setTitle} maxLength={150} /> : null}
        {kind === "article" ? <TextField label="Text" value={body} onChangeText={setBody} multiline maxLength={20000} /> : null}
        {kind === "guide" ? <TextField label="Introduction" value={body} onChangeText={setBody} multiline maxLength={20000} /> : null}

        {isMedia ? (
          <>
            <Text style={styles.heading}>{kind === "video" ? "Video" : "Audio"}</Text>
            {media ? (
              <Text style={styles.text}>
                {media.name}
                {media.durationSeconds ? `, ${formatDuration(media.durationSeconds)}` : ""}
              </Text>
            ) : null}
            <Button
              label={media ? "Choose a different file" : kind === "video" ? "Choose a video" : "Choose an audio file"}
              variant="secondary"
              onPress={kind === "video" ? pickVideo : pickAudio}
            />
            <Text style={styles.muted}>{kind === "video" ? "Up to 10 minutes. Up to a minute shows as a short." : "Talks, interviews and playlists."}</Text>
          </>
        ) : null}

        {isMedia ? null : <Text style={styles.heading}>{kind === "images" ? "Photos" : "Photos (optional)"}</Text>}
        {isMedia ? null : (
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
        {photos.length > 0 && !isMedia ? <Text style={styles.muted}>Tap a photo to remove it.</Text> : null}

        {kind === "guide" ? (
          <>
            {sections.map((section, index) => (
              <View key={index} style={styles.section}>
                <Text style={styles.heading}>Section {index + 1}</Text>
                <TextField label="Heading" value={section.heading} onChangeText={(heading) => updateSection(index, { heading })} maxLength={120} />
                <TextField label="Text (optional)" value={section.body} onChangeText={(text) => updateSection(index, { body: text })} multiline maxLength={5000} />
                {userId ? (
                  <LinkListings userId={userId} selected={section.listingIds} onChange={(ids) => updateSection(index, { listingIds: ids })} />
                ) : null}
                {sections.length > 1 ? (
                  <Button label="Remove section" variant="secondary" onPress={() => setSections(sections.filter((_, at) => at !== index))} />
                ) : null}
              </View>
            ))}
            {sections.length < MAX_SECTIONS ? (
              <Button label="Add a section" variant="secondary" onPress={() => setSections([...sections, EMPTY_SECTION])} />
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.heading}>Link pieces (optional)</Text>
            {userId ? <LinkListings userId={userId} selected={listingIds} onChange={setListingIds} /> : null}
          </>
        )}

        <TextField label="Caption (optional)" value={caption} onChangeText={setCaption} multiline maxLength={2200} />
        <TextField label="Style tags, separated by commas (optional)" value={tags} onChangeText={setTags} autoCapitalize="words" />
        <FormError message={error} />
        <Button label="Post" onPress={post} busy={busy} />
      </View>
    </ScrollView>
  );
}

function missing(
  kind: NewPostKind,
  photos: string[],
  media: MediaFile | null,
  title: string,
  body: string,
  sections: GuideSectionInput[],
): string | null {
  if ((kind === "video" || kind === "audio") && !media) {
    return kind === "video" ? "Choose a video to post." : "Choose an audio file to post.";
  }
  if (kind === "images" && photos.length === 0) {
    return "Add at least one photo.";
  }
  if (kind === "article" && (!title.trim() || !body.trim())) {
    return "An article needs a title and some text.";
  }
  if (kind === "guide" && (!title.trim() || sections.some((section) => !section.heading.trim()))) {
    return "A guide needs a title, and every section needs a heading.";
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
  section: {
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
});
