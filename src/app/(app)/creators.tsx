import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { Grid } from "@/components/grid";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { colors, fonts, italicRoom, WIDE_SCREEN, widePage } from "@/constants/theme";
import { getCreators, matchCreators } from "@/lib/creators";
import type { Creator } from "@/lib/feed";
import { avatarUrl } from "@/lib/profiles";
import { useSession } from "@/lib/session";
import { creatorPath } from "@/lib/creator-link";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; creators: Creator[] };

/** Every creator on RALE as a grid of photos, opened from Creators on Inspiration, with a search at the top. */
export default function Creators() {
  const userId = useSession().session?.user.id;
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");

  useFocusEffect(
    useCallback(() => {
      let current = true;
      getCreators(userId).then((result) => {
        if (current) {
          setState(result.ok ? { status: "loaded", creators: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  const shown = state.status === "loaded" ? matchCreators(state.creators, query) : [];
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader showBack />
      <View style={[styles.content, isWide && styles.contentWide]}>
        <SearchField label="Search creators" value={query} onChangeText={setQuery} />
        <Text accessibilityRole="header" style={styles.title}>
          Creators
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && shown.length === 0 ? (
          <Text style={styles.empty}>{query.trim() ? "No creators match that search." : "No creators yet. Check back soon."}</Text>
        ) : null}
        <Grid columns={isWide ? 5 : 2} gap={10} rowGap={18}>
          {shown.map((creator) => (
            <Pressable
              key={creator.id}
              accessibilityRole="link"
              accessibilityLabel={creator.display_name}
              onPress={() => router.push(creatorPath(creator))}
            >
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 96 },
  contentWide: { ...widePage, paddingTop: 32 },
  title: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 34, lineHeight: 40, color: colors.ink },
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  // Big photos and just the name, so the page reads as a wall of people rather than a list.
  photo: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  initial: { ...italicRoom, fontFamily: fonts.serifItalic, fontSize: 56, color: colors.muted },
  name: { ...italicRoom, marginTop: 8, fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 26, color: colors.ink },
});
