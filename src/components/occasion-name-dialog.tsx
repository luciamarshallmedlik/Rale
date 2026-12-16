import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import type { Result } from "@/lib/listings";
import { MAX_NAME_LENGTH } from "@/lib/occasions";

type OccasionNameDialogProps = {
  title: string;
  initialName: string;
  initialBrief?: string;
  submitLabel: string;
  onSubmit: (name: string, brief: string) => Promise<Result<unknown>>;
  onClose: () => void;
  /** D5: names to pick with one tap, from my Fitting. */
  suggestions?: string[];
  note?: string;
  /** D5: when given, also asks what I'm looking for, with these categories to tap in or out. */
  briefCategories?: string[];
};

export const MAX_BRIEF_LENGTH = 200;
export const BRIEF_CATEGORIES = ["Tops", "Bottoms", "Outerwear", "Shoes"];

const briefParts = (brief: string) => brief.split(",").map((part) => part.trim()).filter(Boolean);
const hasCategory = (brief: string, category: string) => briefParts(brief).some((part) => part.toLowerCase() === category.toLowerCase());

/** Adds a category to the end of what I'm looking for, or takes it out if it's already there. */
export function toggleCategory(brief: string, category: string): string {
  const parts = briefParts(brief);
  return hasCategory(brief, category)
    ? parts.filter((part) => part.toLowerCase() !== category.toLowerCase()).join(", ")
    : [...parts, category.toLowerCase()].join(", ");
}

/** The prototype's "What's the occasion?" dialog, also used to rename one. */
export function OccasionNameDialog({ title, initialName, initialBrief = "", submitLabel, onSubmit, onClose, suggestions = [], note, briefCategories }: OccasionNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [brief, setBrief] = useState(initialBrief);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) {
      setError("Give the occasion a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onSubmit(name, brief);
    setBusy(false);
    if (result.ok) {
      onClose();
    } else {
      setError(result.message);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      {/* Lifts the dialog above the keyboard, and scrolls it when it's taller than the space left. */}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.centre} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
          <View style={styles.top}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
              <Icon name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="Occasion name"
            placeholder="Office Outfits"
            placeholderTextColor={colors.muted}
            value={name}
            onChangeText={setName}
            onSubmitEditing={submit}
            maxLength={MAX_NAME_LENGTH}
            autoFocus
            style={styles.input}
          />
          {suggestions.length > 0 ? (
            <View style={styles.suggestions}>
              {suggestions.map((suggestion) => (
                <Chip key={suggestion} label={suggestion} selected={name === suggestion} onPress={() => setName(suggestion)} />
              ))}
            </View>
          ) : null}
          {briefCategories ? (
            <>
              <TextInput
                accessibilityLabel="What are you looking for?"
                placeholder="Tailored fits in neutrals"
                placeholderTextColor={colors.muted}
                value={brief}
                onChangeText={setBrief}
                maxLength={MAX_BRIEF_LENGTH}
                multiline
                style={[styles.input, styles.briefInput]}
              />
              <View style={styles.suggestions}>
                {briefCategories.map((category) => (
                  <Chip key={category} label={category} selected={hasCategory(brief, category)} onPress={() => setBrief(toggleCategory(brief, category))} />
                ))}
              </View>
            </>
          ) : null}
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <FormError message={error} />
          <Button label={submitLabel} onPress={submit} busy={busy} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(21,20,19,0.55)",
  },
  centre: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 680,
    gap: 12,
    paddingHorizontal: 26,
    paddingTop: 24,
    paddingBottom: 28,
    borderRadius: 22,
    backgroundColor: colors.background,
  },
  top: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 6,
  },
  title: {
    flex: 1,
    fontFamily: fonts.serifItalic,
    fontSize: 36,
    lineHeight: 38,
    color: colors.ink,
  },
  close: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: "#F1EDE6",
  },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  briefInput: { minHeight: 76, paddingTop: 14, textAlignVertical: "top" },
  input: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 14,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
});
