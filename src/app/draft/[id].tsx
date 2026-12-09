import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, radius } from "@/constants/theme";
import {
  type Brand,
  confirmDraft,
  deleteDraft,
  type Draft,
  type DraftChanges,
  type DraftOptions,
  getDraft,
  getDraftOptions,
  MAX_COLOURS,
  missingFields,
  parsePrice,
  priceInput,
  saveDraft,
} from "@/lib/drafts";
import { DELIVERY_SPEEDS, type DeliverySpeed, photoUrl } from "@/lib/listings";

type Loaded = { draft: Draft; options: DraftOptions };
type LoadState = { id: string; status: "loading" } | { id: string; status: "error"; message: string } | ({ id: string; status: "loaded" } & Loaded);

// Same day needs a London collection address, which arrives with S5.
const OFFERED_SPEEDS = DELIVERY_SPEEDS.filter((option) => option.speed !== "same_day");
const PRICE_RULE = "Enter a price in pounds and pence, from £1 to £10,000.";

/** S4: edit every field of a draft, then confirm it, save it for later or delete it. */
export default function EditDraft() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<LoadState>({ id, status: "loading" });

  useEffect(() => {
    let current = true;
    Promise.all([getDraft(id), getDraftOptions()]).then(([draft, options]) => {
      if (!current) {
        return;
      }
      if (!draft.ok || !options.ok) {
        setState({ id, status: "error", message: draft.ok ? (options.ok ? "" : options.message) : draft.message });
      } else if (!draft.value) {
        setState({ id, status: "error", message: "We couldn't find that draft. It may have been confirmed or deleted." });
      } else {
        setState({ id, status: "loaded", draft: draft.value, options: options.value });
      }
    });
    return () => {
      current = false;
    };
  }, [id]);

  if (state.id !== id || state.status === "loading") {
    return (
      <Frame>
        <ActivityIndicator color={colors.ink} />
      </Frame>
    );
  }
  if (state.status === "error") {
    return (
      <Frame>
        <FormError message={state.message} />
      </Frame>
    );
  }
  return <DraftForm key={state.draft.id} draft={state.draft} options={state.options} />;
}

function Frame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Check this piece
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Icon name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>{children}</ScrollView>
    </View>
  );
}

function DraftForm({ draft, options }: Loaded) {
  const [changes, setChanges] = useState<DraftChanges>(draft);
  const [priceText, setPriceText] = useState(priceInput(draft.price_pence));
  const [busy, setBusy] = useState<"save" | "confirm" | "delete" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const brand = options.brands.find((option) => option.id === changes.brand_id) ?? null;
  const priceValid = priceText.trim() === "" || parsePrice(priceText) !== null;
  const missing = missingFields({ ...changes, price_pence: parsePrice(priceText) });
  const canConfirm = missing.length === 0 && priceValid && !brand?.is_banned;

  function update(fields: Partial<DraftChanges>) {
    setChanges((current) => ({ ...current, ...fields }));
  }

  function chooseBrand(option: Brand) {
    if (option.is_banned) {
      setBrandMessage(`RALE doesn't allow listings from ${option.name}. Choose another brand.`);
      return;
    }
    setBrandMessage(null);
    update({ brand_id: option.id });
  }

  function toggleColour(colour: string) {
    if (changes.colours.includes(colour)) {
      update({ colours: changes.colours.filter((value) => value !== colour) });
    } else if (changes.colours.length < MAX_COLOURS) {
      update({ colours: [...changes.colours, colour] });
    }
  }

  function toggleSpeed(speed: DeliverySpeed) {
    const speeds = changes.delivery_speeds.includes(speed)
      ? changes.delivery_speeds.filter((value) => value !== speed)
      : [...changes.delivery_speeds, speed];
    update({ delivery_speeds: speeds });
  }

  async function save(thenConfirm: boolean) {
    if (!priceValid) {
      setError(PRICE_RULE);
      return;
    }
    setBusy(thenConfirm ? "confirm" : "save");
    setError(null);
    const saved = await saveDraft(draft.id, { ...changes, price_pence: parsePrice(priceText) });
    const result = saved.ok && thenConfirm ? await confirmDraft(draft.id) : saved;
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.back();
  }

  async function remove() {
    setBusy("delete");
    setError(null);
    const result = await deleteDraft(draft.id);
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.back();
  }

  return (
    <Frame>
      <View style={styles.photos}>
        {[draft.front_photo_path, draft.back_photo_path].map((path, index) => (
          <View key={index} style={styles.photo}>
            {path ? (
              <Image
                source={photoUrl(path)}
                contentFit="cover"
                style={StyleSheet.absoluteFill}
                accessibilityLabel={index === 0 ? "Front photo" : "Back photo"}
              />
            ) : null}
          </View>
        ))}
      </View>

      <TextRow label="Title" value={changes.title} onChangeText={(title) => update({ title })} maxLength={80} />

      <Section label="Brand" empty={changes.brand_id === null}>
        {brand?.is_banned ? (
          <Text style={styles.problem}>RALE doesn&apos;t allow listings from {brand.name}. Choose another brand to list this piece.</Text>
        ) : null}
        <View style={styles.chips}>
          {options.brands.map((option) => (
            <Chip key={option.id} label={option.name} selected={option.id === changes.brand_id} onPress={() => chooseBrand(option)} />
          ))}
        </View>
        <FormError message={brandMessage} />
      </Section>

      <Choices label="Category" values={options.categories} selected={changes.category} onChoose={(category) => update({ category })} />
      <Choices label="Size" values={options.sizes} selected={changes.size} onChoose={(size) => update({ size })} />
      <Choices
        label="Condition"
        values={options.conditions}
        selected={changes.condition}
        onChoose={(condition) => update({ condition })}
      />

      <Section label={`Colour, up to ${MAX_COLOURS}`} empty={changes.colours.length === 0}>
        <View style={styles.chips}>
          {options.colours.map((colour) => (
            <Chip key={colour} label={colour} selected={changes.colours.includes(colour)} onPress={() => toggleColour(colour)} />
          ))}
        </View>
      </Section>

      <TextRow label="Fabric" value={changes.fabric} onChangeText={(fabric) => update({ fabric })} maxLength={100} />
      <TextRow
        label="Description"
        value={changes.description}
        onChangeText={(description) => update({ description })}
        maxLength={1000}
        multiline
      />
      <TextRow label="Price, £" value={priceText} onChangeText={setPriceText} keyboardType="decimal-pad" />
      {priceValid ? null : <FormError message={PRICE_RULE} />}

      <Section label="Delivery" empty={changes.delivery_speeds.length === 0}>
        <View style={styles.chips}>
          {OFFERED_SPEEDS.map((option) => (
            <Chip
              key={option.speed}
              label={option.label}
              selected={changes.delivery_speeds.includes(option.speed)}
              onPress={() => toggleSpeed(option.speed)}
            />
          ))}
        </View>
      </Section>

      <FormError message={error} />
      {missing.length > 0 ? <Text style={styles.missing}>Add {missing.join(", ").toLowerCase()} to list this piece.</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canConfirm || busy !== null, busy: busy === "confirm" }}
        disabled={!canConfirm || busy !== null}
        onPress={() => save(true)}
        style={[styles.darkPill, !canConfirm && styles.waiting]}
      >
        {busy === "confirm" ? <ActivityIndicator color={colors.background} /> : <Text style={styles.darkPillText}>Confirm and list</Text>}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy !== null, busy: busy === "save" }}
        disabled={busy !== null}
        onPress={() => save(false)}
        style={styles.outlinePill}
      >
        {busy === "save" ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.outlineText}>Save for later</Text>}
      </Pressable>

      {confirmingDelete ? (
        <View style={styles.deleteRow}>
          <Text style={styles.deleteQuestion}>Delete this draft?</Text>
          <Pressable accessibilityRole="button" disabled={busy !== null} onPress={remove}>
            <Text style={styles.deleteLink}>Yes, delete</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(false)}>
            <Text style={styles.keepLink}>Keep it</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(true)} style={styles.deleteRow}>
          <Text style={styles.deleteLink}>Delete draft</Text>
        </Pressable>
      )}
    </Frame>
  );
}

/** The prototype's detail label, with an "Add this" tag while the field is empty. */
function Label({ text, empty }: { text: string; empty: boolean }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {empty ? <Text style={styles.addThis}>Add this</Text> : null}
    </View>
  );
}

function Section({ label, empty, children }: { label: string; empty: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Label text={label} empty={empty} />
      {children}
    </View>
  );
}

function Choices({
  label,
  values,
  selected,
  onChoose,
}: {
  label: string;
  values: string[];
  selected: string | null;
  onChoose: (value: string) => void;
}) {
  return (
    <Section label={label} empty={selected === null}>
      <View style={styles.chips}>
        {values.map((value) => (
          <Chip key={value} label={value} selected={value === selected} onPress={() => onChoose(value)} />
        ))}
      </View>
    </Section>
  );
}

type TextRowProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  maxLength?: number;
  multiline?: boolean;
  keyboardType?: "default" | "decimal-pad";
};

/** A field row in the prototype's style: label on the left, what was filled in on the right. */
function TextRow({ label, value, onChangeText, maxLength, multiline = false, keyboardType = "default" }: TextRowProps) {
  const isEmpty = value.trim() === "";
  return (
    <View style={[styles.row, isEmpty && styles.rowEmpty, multiline && styles.rowMultiline]}>
      <Label text={label} empty={isEmpty} />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        multiline={multiline}
        keyboardType={keyboardType}
        style={[styles.rowInput, multiline && styles.rowInputMultiline]}
        placeholderTextColor={colors.muted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 24,
    lineHeight: 28,
    color: colors.ink,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  content: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    gap: 14,
    paddingHorizontal: 16,
  },
  photos: {
    flexDirection: "row",
    gap: 8,
  },
  photo: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: colors.placeholder,
  },
  section: {
    gap: 10,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  addThis: {
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
    backgroundColor: colors.highlight,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  rowEmpty: {
    borderColor: colors.highlight,
  },
  rowMultiline: {
    flexDirection: "column",
    alignItems: "stretch",
    paddingVertical: 12,
  },
  rowInput: {
    flex: 1,
    minHeight: 44,
    textAlign: "right",
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  rowInputMultiline: {
    minHeight: 88,
    textAlign: "left",
    textAlignVertical: "top",
  },
  problem: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.error,
  },
  missing: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  darkPill: {
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  waiting: {
    opacity: 0.4,
  },
  darkPillText: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.background,
  },
  outlinePill: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  outlineText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  deleteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    minHeight: 44,
  },
  deleteQuestion: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  deleteLink: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.error,
    textDecorationLine: "underline",
  },
  keepLink: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
