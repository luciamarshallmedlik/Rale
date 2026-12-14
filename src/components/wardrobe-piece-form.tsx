import { Image } from "expo-image";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import type { DraftOptions } from "@/lib/drafts";
import { deleteWardrobePiece, isBeingDrafted, MAX_COLOURS, PATTERNS, saveWardrobePiece, type WardrobeChanges, type WardrobePiece } from "@/lib/wardrobe";

/** W2, W3: a wardrobe piece's photo and details, to check or change, save, or delete. */
export function WardrobePieceForm({
  piece,
  options,
  saveLabel = "Save to my wardrobe",
  onDone,
}: {
  piece: WardrobePiece;
  options: DraftOptions;
  saveLabel?: string;
  onDone: () => void;
}) {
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
          <Button label={saveLabel} onPress={() => run(() => saveWardrobePiece(piece.id, changes))} busy={busy} disabled={changes.category === null} />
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
