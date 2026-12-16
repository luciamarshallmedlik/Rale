import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { FormError } from "@/components/form-error";
import { BRIEF_CATEGORIES, OccasionNameDialog } from "@/components/occasion-name-dialog";
import { Grid } from "@/components/grid";
import { Collage } from "@/components/occasion-tiles";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { filtersFromFitting, getMyFitting } from "@/lib/fitting";
import { NO_FILTERS, type Result, type ShopFilters } from "@/lib/listings";
import { createPlannedOccasion, deleteOccasion, getOccasionCovers, getOccasions, type Occasion, planOccasion, renameOccasion } from "@/lib/occasions";

type Dialog = { kind: "new" } | { kind: "edit"; occasion: Occasion } | null;

/**
 * D5, in Wardrobe → Rules → Occasions, as in the prototype: my occasions as photo collages of pieces they match, with
 * what I'm looking for. Tapping one shops it; I can edit (name and what I'm looking for), delete or add one.
 */
export function MyOccasions() {
  const [occasions, setOccasions] = useState<Occasion[] | null>(null);
  const [startingFilters, setStartingFilters] = useState<ShopFilters>(NO_FILTERS);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;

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

  useEffect(() => {
    let current = true;
    getOccasionCovers(occasions ?? []).then((result) => current && result.ok && setCovers(result.value));
    return () => {
      current = false;
    };
  }, [occasions]);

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

  const columns = isWide ? 4 : 2;
  return (
    <View style={styles.section}>
      <FormError message={error} />
      {occasions?.length === 0 ? <Text style={styles.muted}>No occasions yet. Make one for a moment you dress for.</Text> : null}
      <Grid columns={columns} gap={16} rowGap={20}>
        {[
          ...(occasions ?? []).map((occasion) => (
            <View key={occasion.id} style={styles.card}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Shop ${occasion.name}`}
                onPress={() => router.push({ pathname: "/shop", params: { occasion: occasion.id } })}
              >
                <Collage photos={covers[occasion.id] ?? []} style={styles.collage} />
                <Text style={styles.name}>{occasion.name}</Text>
                <Text style={styles.muted}>{summary(occasion)}</Text>
              </Pressable>
              {deleting === occasion.id ? (
                <View style={styles.actions}>
                  <Text style={styles.confirm}>Delete {occasion.name}?</Text>
                  <Pill label="Yes, delete" onPress={() => remove(occasion)} />
                  <Pill label="Keep it" plain onPress={() => setDeleting(null)} />
                </View>
              ) : (
                <View style={styles.actions}>
                  <Link label="Edit" a11y={`Edit ${occasion.name}`} onPress={() => setDialog({ kind: "edit", occasion })} />
                  <Link label="Delete" a11y={`Delete ${occasion.name}`} onPress={() => setDeleting(occasion.id)} />
                </View>
              )}
            </View>
          )),
          <Pressable key="new" accessibilityRole="button" onPress={() => setDialog({ kind: "new" })} style={styles.add}>
            <Text style={styles.addText}>+ New occasion</Text>
          </Pressable>,
        ]}
      </Grid>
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
          describe
          onSubmit={(name, brief) => edit(dialog.occasion, name, brief)}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </View>
  );
}

/** The line under an occasion's name, as in the prototype: what I'm looking for, a few words at a time. */
function summary(occasion: Occasion): string {
  const parts = occasion.brief ? occasion.brief.split(",") : occasion.looksFor;
  const words = parts.map((part) => part.trim()).filter(Boolean);
  return words.length > 0 ? words.join(" · ") : "Shows pieces that suit its name";
}

function Link({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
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
  section: { gap: 10 },
  card: { gap: 4 },
  collage: { aspectRatio: 1, borderRadius: 14, gap: 3 },
  name: { marginTop: 10, fontFamily: fonts.serifItalic, fontSize: 23, lineHeight: 25, color: colors.ink },
  muted: { marginTop: 4, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginLeft: -8 },
  confirm: { marginLeft: 8, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  link: { minHeight: 32, justifyContent: "center", paddingHorizontal: 8 },
  linkText: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textDecorationLine: "underline" },
  pill: { minHeight: 34, justifyContent: "center", paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.ink },
  pillPlain: { borderWidth: 1, borderColor: colors.ink, backgroundColor: "transparent" },
  pillText: { fontFamily: fonts.body, fontSize: 13, color: colors.background },
  pillTextPlain: { color: colors.ink },
  add: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#BDB5A8",
    borderRadius: 14,
  },
  addText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
});
