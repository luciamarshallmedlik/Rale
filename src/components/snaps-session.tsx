import { CameraView } from "expo-camera";
import { Image } from "expo-image";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DetailChips } from "@/components/detail-chips";
import { Icon } from "@/components/icon";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import { compressPhoto, newPieceKey } from "@/lib/capture-queue";
import { DETAILS, mentionedDetails, missingDetailsMessage, type SpokenCommand } from "@/lib/dictation";
import { getDraftOptions } from "@/lib/drafts";
import { useSession } from "@/lib/session";
import { useCaptureUploads } from "@/lib/use-capture-uploads";
import { useDictation } from "@/lib/use-dictation";

type Snapped = { front: string; back: string };
const LIGHT = colors.background;

/**
 * S2, Snaps: photograph every piece first (front, then back), then go through them one at a time saying the details.
 * Each piece uploads as soon as its details are submitted, exactly like a piece from the guided camera.
 */
export function SnapsSession() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const uploads = useCaptureUploads(session?.user.id);
  const camera = useRef<CameraView>(null);
  const [pieces, setPieces] = useState<Snapped[]>([]);
  const [front, setFront] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // null while taking photos; then the index of the piece being described.
  const [describing, setDescribing] = useState<number | null>(null);
  const [brandNames, setBrandNames] = useState<string[]>([]);
  const [flaggedMissing, setFlaggedMissing] = useState(false);
  const dictation = useDictation(onCommand);
  const { stop: stopDictation } = dictation;

  const mentioned = mentionedDetails(dictation.text, brandNames);
  const missingMessage = missingDetailsMessage(mentioned, DETAILS);

  useEffect(() => stopDictation, [stopDictation]);

  useEffect(() => {
    getDraftOptions().then((result) => {
      if (result.ok) {
        setBrandNames(result.value.brands.map((brand) => brand.name));
      }
    });
  }, []);

  function onCommand(command: SpokenCommand) {
    if (command === "next") {
      submit();
    } else if (command === "finished") {
      finish();
    }
  }

  async function takePhoto() {
    if (!camera.current || taking) {
      return;
    }
    setTaking(true);
    setPhotoError(null);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 1, shutterSound: false });
      const uri = await compressPhoto(picture.uri);
      if (front) {
        setPieces((current) => [...current, { front, back: uri }]);
        setFront(null);
      } else {
        setFront(uri);
      }
    } catch (error) {
      console.error("Taking snap failed", error);
      setPhotoError("We couldn't take that photo. Try again.");
    } finally {
      setTaking(false);
    }
  }

  function undo() {
    if (front) {
      setFront(null);
    } else {
      setPieces((current) => current.slice(0, -1));
    }
  }

  function startDescribing() {
    setDescribing(0);
    dictation.start();
  }

  function save(piece: Snapped, transcript: string) {
    uploads
      .add({ key: newPieceKey(), frontUri: piece.front, backUri: piece.back, transcript, forWardrobe: false })
      .catch((error: unknown) => console.error("Saving snapped piece failed", error));
  }

  /** Saves this piece with what was said. Flags missing details once first, like the guided camera. */
  function submit() {
    if (describing === null) {
      return;
    }
    if (missingMessage && !flaggedMissing) {
      setFlaggedMissing(true);
      return;
    }
    save(pieces[describing], dictation.transcript());
    setFlaggedMissing(false);
    if (describing + 1 < pieces.length) {
      setDescribing(describing + 1);
      dictation.start();
    } else {
      leave();
    }
  }

  /** Ends the session. Pieces not yet described are still saved, so their drafts can be filled in when checking them. */
  function finish() {
    if (describing === null) {
      pieces.forEach((piece) => save(piece, ""));
    } else {
      save(pieces[describing], dictation.transcript());
      pieces.slice(describing + 1).forEach((piece) => save(piece, ""));
    }
    leave();
  }

  function leave() {
    stopDictation();
    router.replace("/drafts");
  }

  const current = describing === null ? null : pieces[describing];
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.topBar}>
        <Text style={styles.topText}>
          {current ? `Piece ${(describing ?? 0) + 1} of ${pieces.length}` : `Snaps · ${pieces.length} ${pieces.length === 1 ? "piece" : "pieces"}`}
        </Text>
        {uploads.waiting > 0 ? <Text style={styles.uploading}>Uploading {uploads.waiting}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Finish" onPress={finish} style={styles.close}>
          <Icon name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.finderArea}>
        <View style={styles.finder}>
          {current ? (
            <Image accessibilityLabel="Front photo" source={{ uri: current.front }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" animateShutter />
          )}

          <View style={styles.overlay}>
            {uploads.error ? <Text style={styles.message}>{uploads.error}</Text> : null}
            {dictation.error && current ? <Text style={styles.message}>{dictation.error}</Text> : null}
            {photoError ? <Text style={styles.message}>{photoError}</Text> : null}

            {current ? (
              <>
                <Image accessibilityLabel="Back photo" source={{ uri: current.back }} style={styles.backThumb} contentFit="cover" />
                <DetailChips details={DETAILS} mentioned={mentioned} missingMessage={flaggedMissing ? missingMessage : null} heard={dictation.text} />
                <View style={styles.commands}>
                  <Pressable accessibilityRole="button" onPress={submit} style={styles.limePill}>
                    <Text style={styles.limeText}>Submit</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Finished" onPress={finish} style={styles.outlinePill}>
                    <Text style={styles.outlineText}>Say “Finished”</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.side}>
                  Piece {pieces.length + 1} · {front ? "Back" : "Front"}
                </Text>
                {pieces.length > 0 || front ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                    {pieces.map((piece) => (
                      <Image key={piece.front} source={{ uri: piece.front }} style={styles.stripPhoto} contentFit="cover" />
                    ))}
                    {front ? <Image source={{ uri: front }} style={[styles.stripPhoto, styles.stripHalf]} contentFit="cover" /> : null}
                  </ScrollView>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Take ${front ? "back" : "front"} photo`}
                  accessibilityState={{ busy: taking }}
                  disabled={taking}
                  onPress={takePhoto}
                  style={[styles.shutter, taking && styles.faded]}
                />
                <View style={styles.commands}>
                  {pieces.length > 0 || front ? (
                    <Pressable accessibilityRole="button" onPress={undo} style={styles.outlinePill}>
                      <Text style={styles.outlineText}>Undo last photo</Text>
                    </Pressable>
                  ) : null}
                  {pieces.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: front !== null }}
                      disabled={front !== null}
                      onPress={startDescribing}
                      style={[styles.limePill, front !== null && styles.faded]}
                    >
                      <Text style={styles.limeText}>{front ? "Take the back first" : "Add the details"}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  topText: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: LIGHT },
  uploading: { fontFamily: fonts.body, fontSize: 12, color: "rgba(245, 242, 236, 0.6)" },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245, 242, 236, 0.92)",
  },
  finderArea: { flex: 1, paddingHorizontal: 12, paddingBottom: 16 },
  finder: { flex: 1, borderRadius: 16, overflow: "hidden", backgroundColor: "#333333" },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 32,
    paddingBottom: 18,
    backgroundColor: "rgba(21, 20, 19, 0.7)",
  },
  message: { fontFamily: fonts.body, fontSize: 14, color: colors.highlight, textAlign: "center" },
  side: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 30, lineHeight: 32, color: LIGHT },
  strip: { gap: 6 },
  stripPhoto: { width: 36, height: 48, borderRadius: radius.small, backgroundColor: "#333333" },
  stripHalf: { opacity: 0.6 },
  shutter: { width: 72, height: 72, borderRadius: 36, borderWidth: 5, borderColor: "rgba(245, 242, 236, 0.5)", backgroundColor: LIGHT },
  backThumb: { width: 60, height: 80, borderRadius: radius.small, backgroundColor: "#333333" },
  faded: { opacity: 0.6 },
  commands: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  limePill: { minHeight: 44, justifyContent: "center", paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.highlight },
  limeText: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  outlinePill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "rgba(245, 242, 236, 0.6)",
    borderRadius: radius.pill,
  },
  outlineText: { fontFamily: fonts.body, fontSize: 15, color: LIGHT },
});
