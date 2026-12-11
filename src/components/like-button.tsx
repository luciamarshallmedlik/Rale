import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { setLiked } from "@/lib/comments";

type LikeButtonProps = {
  myId: string | undefined;
  postId: string;
  liked: boolean;
  likes: number;
  onError: (message: string) => void;
};

/** P5: the prototype's "I like this" pill, with the like count. It changes straight away and undoes itself if saving fails. */
export function LikeButton({ myId, postId, liked: initiallyLiked, likes: initialLikes, onError }: LikeButtonProps) {
  const [liked, setLikedState] = useState(initiallyLiked);
  const [likes, setLikes] = useState(initialLikes);

  async function toggle() {
    if (!myId) {
      return onError("Sign in to like posts.");
    }
    const next = !liked;
    setLikedState(next);
    setLikes((count) => count + (next ? 1 : -1));
    const result = await setLiked(myId, postId, next);
    if (!result.ok) {
      setLikedState(!next);
      setLikes((count) => count + (next ? -1 : 1));
      onError(result.message);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={liked ? "Unlike this post" : "I like this"}
      accessibilityState={{ selected: liked }}
      onPress={toggle}
      style={[styles.pill, liked && styles.liked]}
    >
      <Text style={[styles.label, liked && styles.likedLabel]}>
        I like this{likes > 0 ? ` · ${likes}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.chipLine,
    backgroundColor: colors.surface,
  },
  liked: {
    borderColor: colors.ink,
    backgroundColor: colors.ink,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  likedLabel: {
    color: colors.surface,
  },
});
