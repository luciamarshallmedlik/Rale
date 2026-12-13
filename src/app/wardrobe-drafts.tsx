import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { requestWardrobeDraft } from "@/lib/ai-drafts";
import { type DraftOptions, getDraftOptions } from "@/lib/drafts";
import {
  deleteWardrobePiece,
  getWardrobePieces,
  isBeingDrafted,
  MAX_COLOURS,
  PATTERNS,
  saveWardrobePiece,
  type WardrobeChanges,
  type WardrobePiece,
} from "@/lib/wardrobe";

// How often the list refreshes while the AI is still filling in pieces.
const REFRESH_MS = 4000;

type State = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; drafts: WardrobePiece[]; options: DraftOptions };

/** W2: every filmed piece waiting to be checked. I confirm, change or delete each one before it joins my wardrobe. */
export default function WardrobeDrafts() {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(() => {
    let current = true;
    Promise.all([getWardrobePieces(), getDraftOptions()]).then(([pieces, options]) => {
      if (!current) {
        return;
      }
      if (!pieces.ok || !options.ok) {
        setState({ status: "error", message: !pieces.ok ? pieces.message : !options.ok ? options.message : "" });
        return;
      }
      const drafts = pieces.value.filter((piece) => piece.status === "draft");
      drafts.filter(isBeingDrafted).forEach((piece) => requestWardrobeDraft(piece.id));
      setState({ status: "loaded", drafts, options: options.value });
    });
    return () => {
      current = false;
    };
  }, []);

  useFocusEffect(load);

  const drafts = state.status === "loaded" ? state.drafts : [];
  const anyBeingDrafted = drafts.some(isBeingDrafted);

  useEffect(() => {
    if (!anyBeingDrafted) {
      return;
    }
    let stopLoading: () => void = () => undefined;
    const timer = setInterval(() => {
      stopLoading();
      stopLoading = load();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
      stopLoading();
    };
  }, [anyBeingDrafted, load]);

  function done(id: string) {
    if (state.status === "loaded") {
      setState({ ...state, drafts: state.drafts.filter((piece) => piece.id !== id) });
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}>
      <Text style={styles.brand}>RALE</Text>
      <Text accessibilityRole="header" style={styles.title}>
        Check your pieces
      </Text>
      {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
      {state.status === "error" ? <FormError message={state.message} /> : null}
      {state.status === "loaded" ? (
        <>
          <Text style={styles.muted}>
            {drafts.length === 0
              ? "Nothing left to check. Your pieces are in your wardrobe."
              : drafts.length === 1
                ? "1 piece to check"
                : `${drafts.length} pieces to check`}
          </Text>
          {drafts.map((piece) => (
            <DraftPiece key={`${piece.id}-${piece.aiStatus}`} piece={piece} options={state.options} onDone={() => done(piece.id)} />
          ))}
        </>
      ) : null}
      <Button label="Done" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/wardrobe"))} />
    </ScrollView>
  );
}

function DraftPiece({ piece, options, onDone }: { piece: WardrobePiece; options: DraftOptions; onDone: () => void }) {
  const [changes, setChanges] = useState<WardrobeChanges>({
    category: piece.category,
    colours: piece.colours,
    fabric: piece.fabric,
    pattern: piece.pattern,
    brandId: piece.brandId,
  });
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (fields: Partial<WardrobeChanges>) => setChanges((current) => ({ ...current, ...fields }));

  function toggleColour(colour: string) {
    const chosen = changes.colours.includes(colour);
    if (!chosen && changes.colours.length >= MAX_COLOURS) {
      return;
    }
    update({ colours: chosen ? changes.colours.filter((item) => item !== colour) : [...changes.colours, colour] });
  }

  async function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    onDone();
  }

  return (
    <View style={styles.card}>
      {piece.frontPhotoUrl ? (
        <Image source={{ uri: piece.frontPhotoUrl }} style={styles.photo} contentFit="cover" accessibilityLabel="Photo of this piece" />
      ) : (
        <View style={styles.photo} />
      )}
      {isBeingDrafted(piece) ? (
        <View style={styles.drafting}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Filling in the details</Text>
        </View>
      ) : (
        <>
          {piece.aiStatus === "failed" ? <Text style={styles.muted}>We couldn&apos;t fill this one in. Add the details yourself.</Text> : null}
          <Section label="Category" empty={changes.category === null}>
            {options.categories.map((category) => (
              <Chip key={category} label={category} selected={changes.category === category} onPress={() => update({ category })} />
            ))}
          </Section>
          <Section label={`Colours (up to ${MAX_COLOURS})`}>
            {options.colours.map((colour) => (
              <Chip key={colour} label={colour} selected={changes.colours.includes(colour)} onPress={() => toggleColour(colour)} />
            ))}
          </Section>
          <Section label="Pattern">
            {PATTERNS.map((pattern) => (
              <Chip
                key={pattern}
                label={pattern}
                selected={changes.pattern === pattern}
                onPress={() => update({ pattern: changes.pattern === pattern ? null : pattern })}
              />
            ))}
          </Section>
          <Text style={styles.label}>Fabric</Text>
          <TextInput
            accessibilityLabel="Fabric"
            value={changes.fabric}
            onChangeText={(fabric) => update({ fabric })}
            maxLength={60}
            placeholder="For example, wool"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Section label="Brand">
            {options.brands
              .filter((brand) => !brand.is_banned)
              .map((brand) => (
                <Chip
                  key={brand.id}
                  label={brand.name}
                  selected={changes.brandId === brand.id}
                  onPress={() => update({ brandId: changes.brandId === brand.id ? null : brand.id })}
                />
              ))}
          </Section>
          <FormError message={error} />
          <Button label="Save to my wardrobe" onPress={() => run(() => saveWardrobePiece(piece.id, changes))} busy={busy} disabled={changes.category === null} />
        </>
      )}
      {confirmingDelete ? (
        <View style={styles.row}>
          <View style={styles.half}>
            <Button label="Keep it" variant="secondary" onPress={() => setConfirmingDelete(false)} />
          </View>
          <View style={styles.half}>
            <Button label="Delete" onPress={() => run(() => deleteWardrobePiece(piece))} busy={busy} />
          </View>
        </View>
      ) : (
        <Button label="Delete this piece" variant="secondary" onPress={() => setConfirmingDelete(true)} />
      )}
    </View>
  );
}

function Section({ label, empty = false, children }: { label: string; empty?: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.label}>
        {label}
        {empty ? <Text style={styles.add}>  Add this</Text> : null}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" },
  brand: { fontFamily: fonts.body, fontSize: 13, letterSpacing: 2, color: colors.ink },
  title: { fontFamily: fonts.serifItalic, fontSize: 40, lineHeight: 42, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 14 },
  photo: { width: "100%", aspectRatio: 4 / 5, borderRadius: radius.card, backgroundColor: colors.background },
  drafting: { flexDirection: "row", alignItems: "center", gap: 10 },
  section: { gap: 8 },
  label: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  add: { fontFamily: fonts.body, color: colors.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
});
