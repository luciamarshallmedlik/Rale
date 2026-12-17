import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import { getShopOptions } from "@/lib/listings";
import { type ReferenceAnswers, referenceSummary, saveToReferences, SHAPES, TEXTURES } from "@/lib/references";

type SaveToReferencesProps = { myId: string; postId: string; onSaved: () => void; onClose: () => void };

const NO_ANSWERS: ReferenceAnswers = { likesColour: false, colours: [], likesTexture: false, textures: [], likesShape: false, shapes: [] };

/** P6: the prototype's three steps. What do you like about it, tell us a bit more, then saved. */
export function SaveToReferences({ myId, postId, onSaved, onClose }: SaveToReferencesProps) {
  const [step, setStep] = useState<"what" | "more" | "saved">("what");
  const [answers, setAnswers] = useState<ReferenceAnswers>(NO_ANSWERS);
  const [colourOptions, setColourOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getShopOptions().then((result) => {
      if (current && result.ok) {
        setColourOptions(result.value.colours);
      }
    });
    return () => {
      current = false;
    };
  }, []);

  const pickedAny = answers.likesColour || answers.likesTexture || answers.likesShape;

  function toggle(list: "colours" | "textures" | "shapes", value: string) {
    setAnswers((previous) => ({
      ...previous,
      [list]: previous[list].includes(value) ? previous[list].filter((item) => item !== value) : [...previous[list], value],
    }));
  }

  function open(path: "/inspiration?tab=saved" | "/wardrobe?tab=Rules") {
    onClose();
    router.push(path);
  }

  async function save() {
    setBusy(true);
    const result = await saveToReferences(myId, postId, answers);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setStep("saved");
    onSaved();
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.card} contentContainerStyle={styles.cardContent}>
          <View style={styles.top}>
            <Text accessibilityRole="header" style={styles.title}>
              {step === "what" ? "What do you like about it?" : step === "more" ? "Tell us a bit more" : "Saved to References"}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
              <Icon name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          {step === "what" ? (
            <>
              <Text style={styles.muted}>Pick as many as you like</Text>
              <Choice label="Colour" picked={answers.likesColour} onPress={() => setAnswers({ ...answers, likesColour: !answers.likesColour })} />
              <Choice label="Material or texture" picked={answers.likesTexture} onPress={() => setAnswers({ ...answers, likesTexture: !answers.likesTexture })} />
              <Choice label="Silhouette" picked={answers.likesShape} onPress={() => setAnswers({ ...answers, likesShape: !answers.likesShape })} />
              <Button label="Next" onPress={() => setStep("more")} disabled={!pickedAny} />
            </>
          ) : null}

          {step === "more" ? (
            <>
              {answers.likesColour ? (
                <Options title="Which colours?" options={colourOptions} picked={answers.colours} onToggle={(value) => toggle("colours", value)} />
              ) : null}
              {answers.likesTexture ? (
                <Options title="Which texture?" options={TEXTURES} picked={answers.textures} onToggle={(value) => toggle("textures", value)} />
              ) : null}
              {answers.likesShape ? (
                <Options title="What about the shape?" options={SHAPES} picked={answers.shapes} onToggle={(value) => toggle("shapes", value)} />
              ) : null}
              <FormError message={error} />
              <Button label="Save to References" onPress={save} busy={busy} />
              <Button label="Back" variant="secondary" onPress={() => setStep("what")} />
            </>
          ) : null}

          {step === "saved" ? (
            <>
              <Text style={styles.summary}>{referenceSummary(answers)}</Text>
              {answers.colours.length + answers.textures.length + answers.shapes.length > 0 ? (
                <>
                  <Text style={styles.summary}>We&apos;ve added this to your rules as a suggestion.</Text>
                  <Button label="See my rules" variant="secondary" onPress={() => open("/wardrobe?tab=Rules")} />
                </>
              ) : null}
              <Button label="See References" onPress={() => open("/inspiration?tab=saved")} />
              <Button label="Done" variant="secondary" onPress={onClose} />
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Choice({ label, picked, onPress }: { label: string; picked: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: picked }}
      onPress={onPress}
      style={[styles.choice, picked && styles.choicePicked]}
    >
      <Text style={styles.choiceLabel}>{label}</Text>
      {picked ? <Text style={styles.choiceLabel}>✓</Text> : null}
    </Pressable>
  );
}

function Options({ title, options, picked, onToggle }: { title: string; options: readonly string[]; picked: string[]; onToggle: (value: string) => void }) {
  return (
    <View style={styles.options}>
      <Text style={styles.optionsTitle}>{title}</Text>
      <View style={styles.chips}>
        {options.map((option) => (
          <Chip key={option} label={option} selected={picked.includes(option)} onPress={() => onToggle(option)} />
        ))}
      </View>
    </View>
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
    maxWidth: 560,
    flexGrow: 0,
    borderRadius: 22,
    backgroundColor: colors.background,
  },
  cardContent: {
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 28,
  },
  top: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    flex: 1,
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 35,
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
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
  },
  choice: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 54,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  choicePicked: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
  choiceLabel: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  options: {
    gap: 8,
  },
  optionsTitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  summary: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
});
