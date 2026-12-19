import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Grid } from "@/components/grid";
import { SearchField } from "@/components/search-field";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import { matchCreators } from "@/lib/creators";
import type { Creator } from "@/lib/feed";
import { getFollowers } from "@/lib/follows";
import { avatarUrl } from "@/lib/profiles";
import { creatorPath } from "@/lib/creator-link";

type Showing = "following" | "followers";
type CreatorsTabProps = { ownerId: string; following: Creator[]; isMine?: boolean };

/** W3: Wardrobe → Creators: who someone follows or who follows them, laid out like the creators list on Inspiration. */
export function CreatorsTab({ ownerId, following, isMine = true }: CreatorsTabProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [showing, setShowing] = useState<Showing>("following");
  const [followers, setFollowers] = useState<Creator[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (showing !== "followers" || followers) {
      return;
    }
    let current = true;
    getFollowers(ownerId).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setFollowers(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [showing, followers, ownerId]);

  const list = showing === "following" ? following : followers;
  const shown = list ? matchCreators(list, query) : null;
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
      <SearchField label="Search creators" value={query} onChangeText={setQuery} />
      <FormError message={error} />
      {shown === null ? <ActivityIndicator color={colors.ink} /> : null}
      {shown?.length === 0 ? (
        <Text style={styles.empty}>
          {query.trim() ? "No creators match that search." : emptyText(showing, isMine)}
        </Text>
      ) : null}
      <Grid columns={isWide ? 5 : 2} gap={10} rowGap={18}>
        {(shown ?? []).map((creator) => (
          <Pressable key={creator.id} accessibilityRole="link" accessibilityLabel={creator.display_name} onPress={() => router.push(creatorPath(creator))}>
            <View style={styles.photo}>
              {creator.avatar_path ? (
                <Image source={avatarUrl(creator.avatar_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={styles.initial}>{creator.display_name.slice(0, 1).toUpperCase()}</Text>
              )}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {creator.display_name}
            </Text>
          </Pressable>
        ))}
      </Grid>
    </View>
  );
}

function emptyText(showing: Showing, isMine: boolean): string {
  if (showing === "following") {
    return isMine ? "Creators you follow will appear here" : "Not following anyone yet";
  }
  return isMine ? "People who follow you will appear here" : "No followers yet";
}

const styles = StyleSheet.create({
  tab: { gap: 16 },
  switcher: { flexDirection: "row", alignSelf: "flex-start", gap: 2, padding: 3, borderRadius: radius.pill, backgroundColor: colors.chip },
  option: { minHeight: 36, justifyContent: "center", paddingHorizontal: 18, borderRadius: radius.pill },
  optionChosen: { backgroundColor: colors.surface, boxShadow: "0 1px 3px rgba(21,20,19,0.15)" },
  optionLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  // The same as Inspiration's creators list: big square photos and just the name.
  photo: { aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 12, overflow: "hidden", backgroundColor: colors.placeholder },
  initial: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 56, color: colors.muted },
  name: { ...italicRoom, marginTop: 8, fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 26, color: colors.ink },
});
