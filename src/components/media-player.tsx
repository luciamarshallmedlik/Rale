import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet } from "react-native";

import { colors, radius } from "@/constants/theme";
import { type PostVideo, streamUrl } from "@/lib/posts";

/** P1: plays a post's video, streamed from Mux. */
export function MediaPlayer({ video }: { video: PostVideo }) {
  const playbackId = video.playback_id;
  const player = useVideoPlayer(playbackId ? { uri: streamUrl(playbackId), contentType: "hls" } : null);
  if (!playbackId) {
    return null;
  }
  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      fullscreenOptions={{ enable: true }}
      accessibilityLabel="Video player"
      style={styles.video}
    />
  );
}

const styles = StyleSheet.create({
  video: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    aspectRatio: 9 / 16,
    borderRadius: radius.photo,
    backgroundColor: colors.ink,
  },
});
