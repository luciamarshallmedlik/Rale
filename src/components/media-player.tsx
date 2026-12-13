import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { formatDuration, type PostVideo, streamUrl } from "@/lib/posts";

/** P1: plays a post's video or audio, streamed from Mux. */
export function MediaPlayer({ video }: { video: PostVideo }) {
  const playbackId = video.playback_id;
  const player = useVideoPlayer(playbackId ? { uri: streamUrl(playbackId), contentType: "hls" } : null);
  if (!playbackId) {
    return null;
  }
  const isAudio = video.kind === "audio";
  return (
    <View style={styles.wrap}>
      {isAudio && video.duration_seconds ? <Text style={styles.duration}>Listen · {formatDuration(video.duration_seconds)}</Text> : null}
      <VideoView
        player={player}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: !isAudio }}
        accessibilityLabel={isAudio ? "Audio player" : "Video player"}
        style={isAudio ? styles.audio : styles.video}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  video: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    aspectRatio: 9 / 16,
    borderRadius: radius.photo,
    backgroundColor: colors.ink,
  },
  audio: {
    width: "100%",
    height: 56,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  duration: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
});
