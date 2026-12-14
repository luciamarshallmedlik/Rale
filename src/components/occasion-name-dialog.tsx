import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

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
  submitLabel: string;
  onSubmit: (name: string) => Promise<Result<unknown>>;
  onClose: () => void;
  /** D5: names to pick with one tap, from my Fitting. */
  suggestions?: string[];
  note?: string;
};

/** The prototype's "What's the occasion?" dialog, also used to rename one. */
export function OccasionNameDialog({ title, initialName, submitLabel, onSubmit, onClose, suggestions = [], note }: OccasionNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) {
      setError("Give the occasion a name.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await onSubmit(name);
    setBusy(false);
    if (result.ok) {
      onClose();
    } else {
      setError(result.message);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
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
            placeholder="For example Sam’s birthday"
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
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <FormError message={error} />
          <Button label={submitLabel} onPress={submit} busy={busy} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(21,20,19,0.55)",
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
