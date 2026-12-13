import HlsPlayer, { Events } from "hls.js";
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { formatDuration, type PostVideo, streamUrl } from "@/lib/posts";

/** P1 on the web: Chrome and Firefox can't play Mux's HLS streams themselves, so hls.js feeds the video element. */
export function MediaPlayer({ video }: { video: PostVideo }) {
  const element = useRef<HTMLVideoElement>(null);
  const playbackId = video.playback_id;

  useEffect(() => {
    const target = element.current;
    if (!target || !playbackId) {
      return;
    }
    // hls.js's types only declare isSupported on the class, though the lint rule sees the module's named export too.
    // eslint-disable-next-line import/no-named-as-default-member
    if (!HlsPlayer.isSupported()) {
      target.src = streamUrl(playbackId);
      return;
    }
    const hls = new HlsPlayer();
    hls.on(Events.ERROR, (_event, data) => {
      if (data.fatal) {
        console.error("Playing a post's media failed", data.type, data.details);
      }
    });
    hls.loadSource(streamUrl(playbackId));
    hls.attachMedia(target);
    return () => hls.destroy();
  }, [playbackId]);

  if (!playbackId) {
    return null;
  }
  const isAudio = video.kind === "audio";
  return (
    <View style={styles.wrap}>
      {isAudio && video.duration_seconds ? <Text style={styles.duration}>Listen · {formatDuration(video.duration_seconds)}</Text> : null}
      <video
        ref={element}
        controls
        playsInline
        aria-label={isAudio ? "Audio player" : "Video player"}
        style={isAudio ? AUDIO_STYLE : VIDEO_STYLE}
      />
    </View>
  );
}

const VIDEO_STYLE = {
  width: "100%",
  maxWidth: 400,
  alignSelf: "center",
  aspectRatio: "9 / 16",
  borderRadius: radius.photo,
  backgroundColor: colors.ink,
};

const AUDIO_STYLE = {
  width: "100%",
  height: 56,
  borderRadius: radius.card,
  backgroundColor: colors.surface,
};

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  duration: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
});
