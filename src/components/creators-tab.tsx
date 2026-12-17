import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { getFollowers, setFollowing } from "@/lib/follows";
import { avatarUrl } from "@/lib/profiles";

type Showing = "following" | "followers";
type CreatorsTabProps = { myId: string; following: Creator[] };

/** W3: Wardrobe → Creators, as in the prototype: Following or Followers as a grid of photo cards, each with a follow button. */
export function CreatorsTab({ myId, following }: CreatorsTabProps) {
  const [showing, setShowing] = useState<Showing>("following");
  const [followers, setFollowers] = useState<Creator[] | null>(null);
  const [followedIds, setFollowedIds] = useState(() => new Set(following.map((creator) => creator.id)));
  const [error, setError] = useState<string | null>(null);
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 6 : 3;

  useEffect(() => {
    if (showing !== "followers" || followers) {
      return;
    }
    let current = true;
    getFollowers(myId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setFollowers(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [showing, followers, myId]);

  async function toggle(creator: Creator) {
    const follow = !followedIds.has(creator.id);
    setError(null);
    const result = await setFollowing(myId, creator.id, follow);
    if (!result.ok) {
      return setError(result.message);
    }
    setFollowedIds((now) => {
      const next = new Set(now);
      if (follow) {
        next.add(creator.id);
      } else {
        next.delete(creator.id);
      }
      return next;
    });
  }

  const list = showing === "following" ? following : followers;
  return (
    <View style={styles.tab}>
      <View style={styles.switcher}>
        {(["following", "followers"] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: showing === option }}
            onPress={() => setShowing(option)}
            style={[styles.option, showing === option && styles.optionChosen]}
          >
            <Text style={styles.optionLabel}>{option === "following" ? "Following" : "Followers"}</Text>
          </Pressable>
        ))}
      </View>
      <FormError message={error} />
      {list === null ? <ActivityIndicator color={colors.ink} /> : null}
      {list?.length === 0 ? (
        <Text style={styles.empty}>{showing === "following" ? "Creators you follow will appear here" : "People who follow you will appear here"}</Text>
      ) : null}
      <View style={styles.grid}>
        {list?.map((creator) => {
          const followed = followedIds.has(creator.id);
          return (
            <View key={creator.id} style={{ width: `${100 / columns}%`, paddingHorizontal: 4, marginBottom: 16 }}>
              <Pressable accessibilityRole="link" accessibilityLabel={creator.display_name} onPress={() => router.push(`/profile/${creator.username}`)}>
                <View style={styles.photo}>
                  {creator.avatar_path ? (
                    <Image source={avatarUrl(creator.avatar_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
                  ) : (
                    <Text style={styles.initial}>{creator.display_name.slice(0, 1).toUpperCase()}</Text>
                  )}
                </View>
                <Text style={styles.name} numberOfLines={2}>
                  {creator.display_name}
                </Text>
                {creator.style_tags[0] ? <Text style={styles.style}>{creator.style_tags[0]}</Text> : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${followed ? "Unfollow" : "Follow"} ${creator.display_name}`}
                onPress={() => toggle(creator)}
                style={[styles.follow, !followed && styles.followOff]}
              >
                <Text style={[styles.followLabel, !followed && styles.followOffLabel]}>
                  {followed ? "Following" : showing === "followers" ? "Follow back" : "Follow"}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { gap: 16 },
  switcher: { flexDirection: "row", alignSelf: "flex-start", gap: 2, padding: 3, borderRadius: radius.pill, backgroundColor: colors.chip },
  option: { minHeight: 36, justifyContent: "center", paddingHorizontal: 18, borderRadius: radius.pill },
  optionChosen: { backgroundColor: colors.surface, boxShadow: "0 1px 3px rgba(21,20,19,0.15)" },
  optionLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  photo: { aspectRatio: 3 / 4, alignItems: "center", justifyContent: "center", borderRadius: 12, overflow: "hidden", backgroundColor: colors.placeholder },
  initial: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 40, color: colors.muted },
  name: { ...italicRoom, marginTop: 8, fontFamily: fonts.serifItalic, fontSize: 17, lineHeight: 18, color: colors.ink },
  style: { marginTop: 3, fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  follow: { minHeight: 34, alignItems: "center", justifyContent: "center", marginTop: 8, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
  followOff: { backgroundColor: colors.ink },
  followLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  followOffLabel: { color: colors.background },
});
