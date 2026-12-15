import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";

const MAX_QUERY_LENGTH = 100;
const TOO_MANY = "That’s as many keywords as one search can hold. Remove one to add another.";
export const KEYWORD_EXAMPLES = ["Linen", "Knit vest", "Flat shoes", "Midi dress", "Wool coat"];

/** The Shop query holds my keywords, separated by commas. */
export const keywordsFrom = (query: string) => query.split(",").map((part) => part.trim()).filter(Boolean);

type Props = {
  label: string;
  query: string;
  /** Shown to tap until I've added a keyword. */
  examples: string[];
  onChange: (query: string) => void;
};

/** D3 and D5: keywords to narrow the Shop or an occasion, as chips I can remove. */
export function KeywordSearch({ label, query, examples, onChange }: Props) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const keywords = keywordsFrom(query);

  function add(word: string) {
    const keyword = word.replace(/,/g, " ").trim().toLowerCase();
    if (!keyword || keywords.includes(keyword)) {
      setText("");
      return;
    }
    const next = [...keywords, keyword].join(", ");
    if (next.length > MAX_QUERY_LENGTH) {
      setError(TOO_MANY);
      return;
    }
    setError(null);
    setText("");
    onChange(next);
  }

  function remove(keyword: string) {
    setError(null);
    onChange(keywords.filter((other) => other !== keyword).join(", "));
  }

  return (
    <View style={styles.box}>
      <View style={styles.field}>
        <Icon name="search" size={18} color={colors.ink} />
        <TextInput
          accessibilityLabel={label}
          placeholder="Add keywords, like linen or flat shoes"
          placeholderTextColor={colors.muted}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => add(text)}
          returnKeyType="search"
          maxLength={40}
          style={styles.input}
        />
        <Pressable accessibilityRole="button" onPress={() => add(text)} style={styles.add}>
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {keywords.length > 0
          ? keywords.map((keyword) => (
              <Pressable key={keyword} accessibilityRole="button" accessibilityLabel={`Remove ${keyword}`} onPress={() => remove(keyword)} style={styles.keyword}>
                <Text style={styles.keywordText}>{keyword}</Text>
                <Icon name="close" size={12} color={colors.background} />
              </Pressable>
            ))
          : examples.map((example) => <Chip key={example} label={example} selected={false} onPress={() => add(example)} />)}
      </View>
      <FormError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    maxWidth: 680,
    paddingLeft: 18,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, minWidth: 0, minHeight: 50, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  add: { minHeight: 40, justifyContent: "center", paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.ink },
  addText: { fontFamily: fonts.body, fontSize: 14, color: colors.background },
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
