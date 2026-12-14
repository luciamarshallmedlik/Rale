import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import type { Creator } from "@/lib/feed";
import { avatarUrl } from "@/lib/profiles";

type CreatorRowProps = { creators: Creator[]; namesOnPhoto?: boolean };

/** A row of creators as tall photo cards, each opening their page. Inspiration puts the names on the photos, Home under them. */
export function CreatorRow({ creators, namesOnPhoto = false }: CreatorRowProps) {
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
            style={namesOnPhoto ? styles.wideCard : styles.card}
          >
            <View style={styles.photo}>
              {creator.avatar_path ? (
                <Image source={avatarUrl(creator.avatar_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={styles.initial}>{creator.display_name.slice(0, 1).toUpperCase()}</Text>
              )}
              {namesOnPhoto ? (
                <View style={styles.onPhoto}>
                  <Text style={[styles.name, styles.light]} numberOfLines={1}>
                    {creator.display_name}
                  </Text>
                  {tag ? <Text style={[styles.tag, styles.light]}>{tag}</Text> : null}
                </View>
              ) : null}
            </View>
            {namesOnPhoto ? null : (
              <>
                <Text style={styles.name} numberOfLines={2}>
                  {creator.display_name}
                </Text>
                {tag ? <Text style={styles.tag}>{tag}</Text> : null}
              </>
            )}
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
  wideCard: {
    width: 190,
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
  onPhoto: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
  },
  light: {
    color: colors.background,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 6,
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
