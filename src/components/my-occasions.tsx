import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FormError } from "@/components/form-error";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { colors, fonts, radius } from "@/constants/theme";
import { filtersFromFitting, getMyFitting } from "@/lib/fitting";
import { NO_FILTERS, type Result, type ShopFilters } from "@/lib/listings";
import { createPlannedOccasion, deleteOccasion, getOccasions, type Occasion, planOccasion, renameOccasion } from "@/lib/occasions";

type Dialog = { kind: "new" } | { kind: "edit"; occasion: Occasion } | null;

/** D5, in Wardrobe → Rules → Occasions: my occasions, to shop, edit (name and what I'm looking for), delete or add. */
export function MyOccasions() {
  const [occasions, setOccasions] = useState<Occasion[] | null>(null);
  const [startingFilters, setStartingFilters] = useState<ShopFilters>(NO_FILTERS);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getOccasions().then((result) => {
      if (current) {
        setOccasions(result.ok ? result.value : []);
        setError(result.ok ? null : result.message);
      }
    });
    getMyFitting().then((result) => current && result.ok && result.value && setStartingFilters(filtersFromFitting(result.value.answers)));
    return () => {
      current = false;
    };
  }, []);

  async function add(name: string, brief: string): Promise<Result<unknown>> {
    const result = await createPlannedOccasion(name, startingFilters, brief);
    if (result.ok) {
      setOccasions((list) => [...(list ?? []), result.value.occasion]);
      setError(result.value.planError);
    }
    return result;
  }

  async function edit(occasion: Occasion, name: string, brief: string): Promise<Result<unknown>> {
    if (name.trim() !== occasion.name) {
      const renamed = await renameOccasion(occasion.id, name);
      if (!renamed.ok) {
        return renamed;
      }
    }
    let looksFor = occasion.looksFor;
    if (brief.trim() !== occasion.brief) {
      const planned = await planOccasion(occasion.id, brief);
      if (!planned.ok) {
        return planned;
      }
      looksFor = planned.value;
    }
    setOccasions((list) =>
      (list ?? []).map((item) => (item.id === occasion.id ? { ...item, name: name.trim(), brief: brief.trim(), looksFor } : item)),
    );
    return { ok: true, value: null };
  }

  async function remove(occasion: Occasion) {
    const result = await deleteOccasion(occasion.id);
    setDeleting(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOccasions((list) => (list ?? []).filter((item) => item.id !== occasion.id));
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Your occasions
      </Text>
      <FormError message={error} />
      {occasions?.length === 0 ? <Text style={styles.muted}>No occasions yet. Make one for a moment you dress for.</Text> : null}
      {(occasions ?? []).map((occasion) => (
        <View key={occasion.id} style={styles.card}>
          <View style={styles.text}>
            <Text style={styles.name}>{occasion.name}</Text>
            <Text style={styles.muted}>{occasion.brief ? `Looking for: ${occasion.brief}` : "Shows pieces that suit its name"}</Text>
          </View>
          {deleting === occasion.id ? (
            <View style={styles.actions}>
              <Text style={styles.confirm}>Delete {occasion.name}?</Text>
              <Pill label="Yes, delete" onPress={() => remove(occasion)} />
              <Pill label="Keep it" plain onPress={() => setDeleting(null)} />
            </View>
          ) : (
            <View style={styles.actions}>
              <Pill
                label={`Shop ${occasion.name}`}
                onPress={() => router.push({ pathname: "/shop", params: { occasion: occasion.id } })}
              />
              <Pill label="Edit" a11y={`Edit ${occasion.name}`} plain onPress={() => setDialog({ kind: "edit", occasion })} />
              <Pill label="Delete" a11y={`Delete ${occasion.name}`} plain onPress={() => setDeleting(occasion.id)} />
            </View>
          )}
        </View>
      ))}
      <Pressable accessibilityRole="button" onPress={() => setDialog({ kind: "new" })} style={styles.add}>
        <Text style={styles.addText}>+ New occasion</Text>
      </Pressable>
      {dialog?.kind === "new" ? (
        <OccasionNameDialog
          title="What’s the occasion?"
          initialName=""
          submitLabel="Create occasion"
          briefCategories={BRIEF_CATEGORIES}
          onSubmit={add}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "edit" ? (
        <OccasionNameDialog
          title="Edit occasion"
          initialName={dialog.occasion.name}
          initialBrief={dialog.occasion.brief}
          submitLabel="Save"
          briefCategories={BRIEF_CATEGORIES}
          onSubmit={(name, brief) => edit(dialog.occasion, name, brief)}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </View>
  );
}

function Pill({ label, a11y, plain = false, onPress }: { label: string; a11y?: string; plain?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} style={[styles.pill, plain && styles.pillPlain]}>
      <Text style={[styles.pillText, plain && styles.pillTextPlain]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, marginTop: 24 },
  heading: { fontFamily: fonts.serifItalic, fontSize: 38, lineHeight: 40, color: colors.ink },
  card: { gap: 12, padding: 18, borderRadius: 18, backgroundColor: colors.surface },
  text: { gap: 4 },
  name: { fontFamily: fonts.serifItalic, fontSize: 28, lineHeight: 30, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  confirm: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  pill: { minHeight: 38, justifyContent: "center", paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.ink },
  pillPlain: { borderWidth: 1, borderColor: colors.ink, backgroundColor: "transparent" },
  pillText: { fontFamily: fonts.body, fontSize: 13, color: colors.background },
  pillTextPlain: { color: colors.ink },
  add: {
    alignSelf: "flex-start",
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  addText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
});
