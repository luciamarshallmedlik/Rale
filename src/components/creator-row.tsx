import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { Avatar } from "@/components/avatar";
import { colors, fonts } from "@/constants/theme";
import type { Creator } from "@/lib/feed";

/** A row of creators, each opening their page. */
export function CreatorRow({ creators }: { creators: Creator[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {creators.map((creator) => (
        <Pressable
          key={creator.id}
          accessibilityRole="link"
          accessibilityLabel={creator.display_name}
          onPress={() => router.push(`/profile/${creator.username}`)}
          style={styles.creator}
        >
          <Avatar path={creator.avatar_path} name={creator.display_name} size={72} />
          <Text style={styles.name} numberOfLines={1}>
            {creator.display_name}
          </Text>
          {creator.style_tags[0] ? <Text style={styles.tag}>{creator.style_tags[0]}</Text> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 16,
  },
  creator: {
    width: 84,
    alignItems: "center",
    gap: 4,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  tag: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
});
