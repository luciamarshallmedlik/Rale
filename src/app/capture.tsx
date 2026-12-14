import { CameraView } from "expo-camera";
import { Image } from "expo-image";
import { useKeepAwake } from "expo-keep-awake";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import { compressPhoto, newPieceKey } from "@/lib/capture-queue";
import { DETAILS, mentionedDetails, missingDetailsMessage, type SpokenCommand, WARDROBE_DETAILS } from "@/lib/dictation";
import { getDraftOptions } from "@/lib/drafts";
import { useSession } from "@/lib/session";
import { useCaptureUploads } from "@/lib/use-capture-uploads";
import { useDictation } from "@/lib/use-dictation";

type Side = "front" | "back";
type Photos = Record<Side, string | null>;

const NO_PHOTOS: Photos = { front: null, back: null };
const LIGHT = colors.background;
const RECORDING = "#E8553B";

/**
 * S2: the guided camera. Each piece gets a front photo, a back photo and what the seller says about it.
 * W2: opened with ?for=wardrobe, the same camera adds pieces to my own wardrobe instead of drafting listings.
 */
export default function Capture() {
  const forWardrobe = useLocalSearchParams<{ for?: string }>().for === "wardrobe";
  if (Platform.OS === "web") {
    return <Redirect href={forWardrobe ? "/wardrobe?tab=Pieces" : "/sell"} />;
  }
  return <CaptureSession forWardrobe={forWardrobe} />;
}

function CaptureSession({ forWardrobe }: { forWardrobe: boolean }) {
  const details = forWardrobe ? WARDROBE_DETAILS : DETAILS;
  const draftsPage = forWardrobe ? "/wardrobe-drafts" : "/drafts";
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const uploads = useCaptureUploads(session?.user.id);
  const camera = useRef<CameraView>(null);
  const [photos, setPhotos] = useState<Photos>(NO_PHOTOS);
  const [taking, setTaking] = useState(false);
  const [pieceNumber, setPieceNumber] = useState(1);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [brandNames, setBrandNames] = useState<string[]>([]);
  // Set once the seller has been told what's missing for this piece; moving on again then carries on.
  const [flaggedMissing, setFlaggedMissing] = useState(false);
  const dictation = useDictation(onCommand);
  const { start: startDictation, stop: stopDictation } = dictation;

  const sideToTake: Side | null = !photos.front ? "front" : !photos.back ? "back" : null;
  const mentioned = mentionedDetails(dictation.text, brandNames);
  const allMentioned = details.every((detail) => mentioned.has(detail));
  const missingMessage = missingDetailsMessage(mentioned, details);

  useEffect(() => {
    startDictation();
    return stopDictation;
  }, [startDictation, stopDictation]);

  useEffect(() => {
    getDraftOptions().then((result) => {
      if (result.ok) {
        setBrandNames(result.value.brands.map((brand) => brand.name));
      }
    });
  }, []);

  function onCommand(command: SpokenCommand) {
    if (command === "photo" && sideToTake) {
      takePhoto(sideToTake);
    } else if (command === "next") {
      nextPiece();
    } else if (command === "finished") {
      finishSession();
    }
  }

  async function takePhoto(side: Side) {
    if (!camera.current || taking) {
      return;
    }
    setTaking(true);
    setPhotoError(null);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 1, shutterSound: false });
      const uri = await compressPhoto(picture.uri);
      setPhotos((current) => ({ ...current, [side]: uri }));
    } catch (error) {
      console.error("Taking capture photo failed", error);
      setPhotoError("We couldn't take that photo. Try again.");
    } finally {
      setTaking(false);
    }
  }

  /** Saves the current piece to upload. Does nothing until both photos are taken. */
  function savePiece(): boolean {
    if (!photos.front || !photos.back) {
      return false;
    }
    const piece = { key: newPieceKey(), frontUri: photos.front, backUri: photos.back, transcript: dictation.transcript(), forWardrobe };
    setPhotos(NO_PHOTOS);
    uploads.add(piece).catch((error: unknown) => console.error("Saving captured piece failed", error));
    return true;
  }

  /** Flags missing details the first time the seller tries to move on; true if they still need telling. */
  function flagMissingDetails(): boolean {
    if (sideToTake || !missingMessage || flaggedMissing) {
      return false;
    }
    setFlaggedMissing(true);
    return true;
  }

  function nextPiece() {
    if (flagMissingDetails()) {
      return;
    }
    if (savePiece()) {
      setFlaggedMissing(false);
      setPieceNumber((current) => current + 1);
      startDictation();
    }
  }

  function finishSession() {
    if (flagMissingDetails()) {
      return;
    }
    finish();
  }

  /** Leaves the camera, keeping the current piece if both photos are taken. */
  function finish() {
    savePiece();
    stopDictation();
    router.replace(draftsPage);
  }

  if (uploads.stopped) {
    return (
      <View style={[styles.stoppedScreen, { paddingTop: insets.top + 80 }]}>
        <Text accessibilityRole="alert" style={styles.stoppedTitle}>
          {uploads.error}
        </Text>
        <Pressable accessibilityRole="button" onPress={finish} style={styles.darkPill}>
          <Text style={styles.darkPillText}>Check your drafts</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.topBar}>
        <View style={styles.itemLabel}>
          <View style={[styles.dot, { backgroundColor: dictation.listening ? RECORDING : "rgba(245, 242, 236, 0.4)" }]} />
          <Text style={styles.topText}>Item {pieceNumber}</Text>
          {uploads.waiting > 0 ? <Text style={styles.uploading}>Uploading {uploads.waiting}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Finish" onPress={finish} style={styles.close}>
          <Icon name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.finderArea}>
        <View style={styles.finder}>
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" animateShutter />
          {sideToTake ? <Corners /> : null}

          <View style={styles.overlay}>
            {uploads.error ? (
              <Pressable accessibilityRole="button" onPress={uploads.upload}>
                <Text style={styles.message}>{uploads.error} Tap to try now.</Text>
              </Pressable>
            ) : null}
            {dictation.error ? <Text style={styles.message}>{dictation.error}</Text> : null}
            {photoError ? <Text style={styles.message}>{photoError}</Text> : null}

            {sideToTake ? (
              <>
                <Text style={styles.side}>{sideToTake === "front" ? "Front" : "Back"}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Take ${sideToTake} photo`}
                  accessibilityState={{ busy: taking }}
                  disabled={taking}
                  onPress={() => takePhoto(sideToTake)}
                  style={[styles.limePill, taking && styles.faded]}
                >
                  <Icon name="mic" size={20} color={colors.ink} />
                  <Text style={styles.limePillText}>Say “Photo”</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.chips}>
                  {details.map((detail) => (
                    <Text key={detail} style={[styles.chip, mentioned.has(detail) && styles.chipDone]}>
                      {detail}
                    </Text>
                  ))}
                </View>
                {flaggedMissing && missingMessage ? (
                  <Text accessibilityRole="alert" style={styles.message}>
                    {missingMessage}
                  </Text>
                ) : null}
                {dictation.text ? (
                  <Text style={styles.heard} numberOfLines={3}>
                    {dictation.text}
                  </Text>
                ) : null}
                <View style={styles.speakRow}>
                  <Thumbnail label="front" uri={photos.front} onRetake={() => setPhotos((current) => ({ ...current, front: null }))} />
                  <View accessibilityLabel="Listening" style={styles.mic}>
                    <Icon name="mic" size={26} color={colors.ink} />
                  </View>
                  <Thumbnail label="back" uri={photos.back} onRetake={() => setPhotos((current) => ({ ...current, back: null }))} />
                </View>
                <View style={styles.commands}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next"
                    onPress={nextPiece}
                    style={[styles.nextPill, !allMentioned && styles.nextPillWaiting]}
                  >
                    <Text style={[styles.nextText, !allMentioned && styles.nextTextWaiting]}>Say “Next”</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Finished" onPress={finishSession} style={styles.outlinePill}>
                    <Text style={styles.outlineText}>Say “Finished”</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

/** The four corner guides that frame the piece while a photo is due. */
function Corners() {
  return (
    <>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
    </>
  );
}

function Thumbnail({ label, uri, onRetake }: { label: Side; uri: string | null; onRetake: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Retake ${label} photo`} onPress={onRetake} style={styles.thumbnail}>
      {uri ? <Image source={{ uri }} style={styles.thumbnailImage} contentFit="cover" /> : <View style={styles.thumbnailImage} />}
      <Text style={styles.retake}>Retake</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  topText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: LIGHT,
  },
  uploading: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: "rgba(245, 242, 236, 0.6)",
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245, 242, 236, 0.92)",
  },
  finderArea: {
    flex: 1,
    paddingHorizontal: 12,
    paddingBottom: 16,
  },
  finder: {
    flex: 1,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#333333",
  },
  corner: {
    position: "absolute",
    width: 28,
    height: 28,
    borderColor: LIGHT,
  },
  topLeft: { top: "14%", left: "12%", borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 },
  topRight: { top: "14%", right: "12%", borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 },
  bottomLeft: { bottom: "14%", left: "12%", borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 },
  bottomRight: { bottom: "14%", right: "12%", borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 18,
    backgroundColor: "rgba(21, 20, 19, 0.7)",
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.highlight,
    textAlign: "center",
  },
  side: {
    fontFamily: fonts.serifItalic,
    fontSize: 34,
    lineHeight: 36,
    color: LIGHT,
  },
  limePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 50,
    paddingLeft: 14,
    paddingRight: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  limePillText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  faded: {
    opacity: 0.6,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  chip: {
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  chipDone: {
    color: "rgba(245, 242, 236, 0.7)",
    backgroundColor: "rgba(245, 242, 236, 0.25)",
    textDecorationLine: "line-through",
  },
  heard: {
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    lineHeight: 24,
    color: LIGHT,
    textAlign: "center",
  },
  speakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  mic: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.highlight,
    boxShadow: "0 0 0 8px rgba(215, 224, 74, 0.25)",
  },
  thumbnail: {
    alignItems: "center",
    gap: 4,
  },
  thumbnailImage: {
    width: 48,
    height: 64,
    borderRadius: radius.small,
    backgroundColor: "#333333",
  },
  retake: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: LIGHT,
    textDecorationLine: "underline",
  },
  commands: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  nextPill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
  },
  nextPillWaiting: {
    backgroundColor: "rgba(245, 242, 236, 0.25)",
  },
  nextText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  nextTextWaiting: {
    color: "rgba(245, 242, 236, 0.6)",
  },
  outlinePill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(245, 242, 236, 0.5)",
  },
  outlineText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: LIGHT,
  },
  stoppedScreen: {
    flex: 1,
    alignItems: "center",
    gap: 26,
    paddingHorizontal: 16,
    backgroundColor: colors.background,
  },
  stoppedTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 38,
    color: colors.ink,
    textAlign: "center",
  },
  darkPill: {
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  darkPillText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: LIGHT,
  },
});
