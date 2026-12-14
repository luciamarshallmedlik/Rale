import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { avatarUrl } from "@/lib/profiles";

type CreatorRowProps = { creators: Creator[] };

/** A row of creators as tall photo cards with their name underneath, each opening their page. */
export function CreatorRow({ creators }: CreatorRowProps) {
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
            style={styles.card}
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
    gap: 12,
  },
  card: {
    width: 112,
    gap: 6,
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
    fontFamily: fonts.serifItalic,
    fontSize: 48,
    color: colors.muted,
  },
  name: {
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    lineHeight: 23,
    color: colors.ink,
  },
  tag: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
