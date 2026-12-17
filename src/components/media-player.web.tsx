import HlsPlayer, { Events } from "hls.js";
import { useEffect, useRef } from "react";
import { colors, radius } from "@/constants/theme";
import { type PostVideo, streamUrl } from "@/lib/posts";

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
  return <video ref={element} controls playsInline aria-label="Video player" style={VIDEO_STYLE} />;
}

const VIDEO_STYLE = {
  width: "100%",
  maxWidth: 400,
  alignSelf: "center",
  aspectRatio: "9 / 16",
  borderRadius: radius.photo,
  backgroundColor: colors.ink,
};
