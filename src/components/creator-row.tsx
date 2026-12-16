import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { avatarUrl } from "@/lib/profiles";

type CreatorRowProps = { creators: Creator[] };

/** A row of creators as tall photo cards with their name underneath, each opening their page. */
export function CreatorRow({ creators }: CreatorRowProps) {
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {creators.map((creator) => {
        const tag = creator.style_tags[0];
        return (
          <Pressable
            key={creator.id}
            accessibilityRole="link"
            accessibilityLabel={creator.display_name}
            onPress={() => router.push(`/profile/${creator.username}`)}
            style={[styles.card, isWide ? styles.cardWide : styles.cardPhone]}
          >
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
            {tag ? <Text style={styles.tag}>{tag}</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 16,
  },
  card: {
    gap: 4,
  },
  // As in the prototype: 200 wide on wide screens, a little smaller on phones.
  cardWide: {
    width: 200,
  },
  cardPhone: {
    width: 150,
  },
  photo: {
    aspectRatio: 3 / 4,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.input,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  initial: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 48,
    color: colors.muted,
  },
  name: {
    ...italicRoom,
    marginTop: 8,
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    lineHeight: 26,
    color: colors.ink,
  },
  tag: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
