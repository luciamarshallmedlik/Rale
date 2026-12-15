import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";

/** An occasion's saved keywords live in its query, separated by commas. */
export const keywordsFrom = (query: string) => query.split(",").map((part) => part.trim()).filter(Boolean);

/** D5: the searches I've added to an occasion, each one a chip I can remove. */
export function KeywordChips({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  const keywords = keywordsFrom(query);
  if (keywords.length === 0) {
    return null;
  }
  return (
    <View style={styles.chips}>
      {keywords.map((keyword) => (
        <Pressable
          key={keyword}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${keyword}`}
          onPress={() => onChange(keywords.filter((other) => other !== keyword).join(", "))}
          style={styles.keyword}
        >
          <Text style={styles.keywordText}>{keyword}</Text>
          <Icon name="close" size={12} color={colors.background} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  keyword: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  keywordText: { fontFamily: fonts.body, fontSize: 13, color: colors.background },
});
