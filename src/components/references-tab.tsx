import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { PillTab } from "@/components/pill-tab";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { POST_KIND_LABELS, postCoverUrl } from "@/lib/posts";
import { type Reference, referenceSummary } from "@/lib/references";
import { addRule, MAX_RULE_LENGTH, RULE_GROUPS, type RuleGroup } from "@/lib/rules";

/** W3 and P6: Wardrobe → References, as in the prototype. Each saved post shows what I like about it, and can become a rule. */
export function ReferencesTab({ references }: { references: Reference[] }) {
  const columns = useWindowDimensions().width >= WIDE_SCREEN ? 4 : 1;
  const [likedOnly, setLikedOnly] = useState(false);
  if (references.length === 0) {
    return <Text style={styles.empty}>Save posts that inspire you and they&apos;ll appear here</Text>;
  }
  const shown = likedOnly ? references.filter((reference) => likedTags(reference).length > 0) : references;
  return (
    <View style={styles.tab}>
      <View style={styles.filters}>
        <PillTab label="All" filter selected={!likedOnly} onPress={() => setLikedOnly(false)} />
        <PillTab label="I like this" filter selected={likedOnly} onPress={() => setLikedOnly(true)} />
      </View>
      {shown.length === 0 ? <Text style={styles.empty}>Nothing you&apos;ve said you like yet</Text> : null}
      <View style={styles.grid}>
        {shown.map((reference) => (
          <View key={reference.post.id} style={{ width: `${100 / columns}%`, paddingHorizontal: 4, marginBottom: 8 }}>
            <ReferenceCard reference={reference} />
          </View>
        ))}
      </View>
    </View>
  );
}

function likedTags({ answers }: Reference): string[] {
  return [answers.likesColour && "Colour", answers.likesTexture && "Texture", answers.likesShape && "Shape"].filter((tag) => typeof tag === "string");
}

function ReferenceCard({ reference }: { reference: Reference }) {
  const { post } = reference;
  const cover = postCoverUrl(post);
  const tags = likedTags(reference);
  const title = post.title ?? post.caption;
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="link" accessibilityLabel={title || `Post by ${post.author?.display_name ?? "someone"}`} onPress={() => router.push(`/post/${post.id}`)} style={styles.top}>
        <View style={styles.cover}>
          {cover ? <Image source={cover} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Text style={styles.coverTitle}>{POST_KIND_LABELS[post.kind]}</Text>}
        </View>
        <View style={styles.about}>
          {tags.length > 0 ? (
            <View style={styles.tags}>
              {tags.map((tag) => (
                <Text key={tag} style={styles.tag}>
                  {tag}
                </Text>
              ))}
            </View>
          ) : null}
          {tags.length > 0 ? <Text style={styles.summary}>{referenceSummary(reference.answers)}</Text> : null}
          {title ? (
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
          ) : null}
          {post.author ? <Text style={styles.author}>{post.author.display_name}</Text> : null}
        </View>
      </Pressable>
      <MakeARule />
    </View>
  );
}

function MakeARule() {
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [group, setGroup] = useState<RuleGroup>("Colours");
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    const result = await addRule(group, text);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setWriting(false);
    setText("");
    setAdded(true);
  }

  if (added) {
    return <Text style={styles.added}>Added to your rules</Text>;
  }
  if (!writing) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setWriting(true)} style={[styles.outline, styles.ruleButton]}>
        <Text style={styles.outlineText}>Turn into a rule</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.rule}>
      <TextInput
        accessibilityLabel="Rule"
        placeholder="Write your own rule"
        placeholderTextColor={colors.muted}
        value={text}
        onChangeText={setText}
        maxLength={MAX_RULE_LENGTH}
        style={styles.ruleInput}
        autoFocus
      />
      <View style={styles.groups}>
        {RULE_GROUPS.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: group === name }}
            onPress={() => setGroup(name)}
            style={[styles.groupPill, group === name && styles.groupChosen]}
          >
            <Text style={[styles.groupText, group === name && styles.groupChosenText]}>{name}</Text>
          </Pressable>
        ))}
      </View>
      <FormError message={error} />
      <View style={styles.ruleActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add rule"
          accessibilityState={{ busy, disabled: busy || text.trim() === "" }}
          disabled={busy || text.trim() === ""}
          onPress={add}
          style={[styles.addButton, text.trim() === "" && styles.disabled]}
        >
          <Text style={styles.addText}>Add</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setWriting(false)} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  tab: { gap: 14 },
  filters: { flexDirection: "row", gap: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", marginHorizontal: -4 },
  card: { padding: 12, borderRadius: 14, backgroundColor: colors.surface },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  cover: { width: 88, aspectRatio: 3 / 4, justifyContent: "flex-end", padding: 8, borderRadius: 8, overflow: "hidden", backgroundColor: colors.placeholder },
  coverTitle: { fontFamily: fonts.serifItalic, fontSize: 16, lineHeight: 17, color: colors.ink },
  about: { flex: 1, minWidth: 0, gap: 8 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.ink,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.background,
  },
  summary: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.ink },
  title: { fontFamily: fonts.serifItalic, fontSize: 18, lineHeight: 20, color: colors.ink },
  author: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  outline: { minHeight: 36, justifyContent: "center", paddingHorizontal: 14, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
  outlineText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  ruleButton: { alignSelf: "flex-start", marginTop: 12 },
  added: { marginTop: 12, fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  rule: { gap: 12, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  ruleInput: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.ink,
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    color: colors.ink,
  },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  groupPill: { minHeight: 30, justifyContent: "center", paddingHorizontal: 10, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.pill },
  groupChosen: { backgroundColor: colors.ink },
  groupText: { fontFamily: fonts.body, fontSize: 12, color: colors.ink },
  groupChosenText: { color: colors.background },
  ruleActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  addButton: { minHeight: 38, justifyContent: "center", paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.ink },
  addText: { fontFamily: fonts.body, fontSize: 13, color: colors.background },
  disabled: { opacity: 0.4 },
  cancel: { minHeight: 38, justifyContent: "center", paddingHorizontal: 10 },
  cancelText: { fontFamily: fonts.body, fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
});
