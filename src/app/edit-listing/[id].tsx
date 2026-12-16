import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip } from "@/components/chip";
import { DeliverySpeeds } from "@/components/delivery-speeds";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { colors, fonts, italicRoom, radius } from "@/constants/theme";
import {
  type Brand,
  confirmDraft,
  deleteListing,
  type Draft,
  type DraftChanges,
  type DraftOptions,
  getDraftOptions,
  getListingToEdit,
  MAX_COLOURS,
  missingFields,
  parsePrice,
  priceInput,
  saveListing,
  setListingAvailable,
} from "@/lib/drafts";
import { getLowestOffer, setLowestOffer } from "@/lib/offers";
import { photoUrl } from "@/lib/listings";
import { BRAND_TAGS, getSellerSettings, type SellerSettings, setBrandTag, setChangeOfMindExempt } from "@/lib/seller";
import { useSession } from "@/lib/session";

type Loaded = { draft: Draft; options: DraftOptions; settings: SellerSettings; lowestOffer: number | null };
type LoadState = { id: string; status: "loading" } | { id: string; status: "error"; message: string } | ({ id: string; status: "loaded" } & Loaded);
type Busy = "save" | "confirm" | "delete" | "availability" | null;

const PRICE_RULE = "Enter a price in pounds and pence, from £1 to £10,000.";
const NOT_FOUND = "We couldn't find that piece. It may have sold or been deleted.";

/** S4 and S6: edit every field of a draft or a listing, list it, pause it or delete it. */
export default function EditListing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<LoadState>({ id, status: "loading" });

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    Promise.all([getListingToEdit(id), getDraftOptions(), getSellerSettings(userId), getLowestOffer(id)]).then(([draft, options, settings, lowestOffer]) => {
      if (!current) {
        return;
      }
      const failed = [draft, options, settings, lowestOffer].find((result) => !result.ok);
      if (failed && !failed.ok) {
        setState({ id, status: "error", message: failed.message });
      } else if (!draft.ok || !options.ok || !settings.ok || !lowestOffer.ok || !draft.value) {
        setState({ id, status: "error", message: NOT_FOUND });
      } else {
        setState({ id, status: "loaded", draft: draft.value, options: options.value, settings: settings.value, lowestOffer: lowestOffer.value });
      }
    });
    return () => {
      current = false;
    };
  }, [id, userId]);

  if (state.id !== id || state.status === "loading") {
    return (
      <Frame title="Check this piece">
        <ActivityIndicator color={colors.ink} />
      </Frame>
    );
  }
  if (state.status === "error") {
    return (
      <Frame title="Check this piece">
        <FormError message={state.message} />
      </Frame>
    );
  }
  return (
    <ListingForm key={state.draft.id} draft={state.draft} options={state.options} settings={state.settings} lowestOffer={state.lowestOffer} />
  );
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Icon name="close" size={20} color={colors.ink} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>{children}</ScrollView>
    </View>
  );
}

function ListingForm({ draft, options, settings: loadedSettings, lowestOffer }: Loaded) {
  const isDraft = draft.status === "draft";
  const [changes, setChanges] = useState<DraftChanges>(draft);
  const [settings, setSettings] = useState(loadedSettings);
  const [priceText, setPriceText] = useState(priceInput(draft.price_pence));
  const [lowestOfferText, setLowestOfferText] = useState(priceInput(lowestOffer));
  const [noChangeOfMind, setNoChangeOfMind] = useState(draft.no_change_of_mind_return);
  const profile = useSession().profile;
  const isBusiness = profile?.seller_kind === "business";
  const [brandTag, setBrandTagChoice] = useState(draft.brand_tag);
  const [busy, setBusy] = useState<Busy>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [brandMessage, setBrandMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const brand = options.brands.find((option) => option.id === changes.brand_id) ?? null;
  const priceValid = priceText.trim() === "" || parsePrice(priceText) !== null;
  const lowestOfferPence = lowestOfferText.trim() === "" ? null : parsePrice(lowestOfferText);
  const lowestOfferValid = lowestOfferText.trim() === "" || lowestOfferPence !== null;
  const missing = missingFields({ ...changes, price_pence: parsePrice(priceText) });
  const canConfirm = missing.length === 0 && priceValid && !brand?.is_banned;
  const thing = isDraft ? "draft" : "listing";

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

  async function run(kind: Busy, action: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setBusy(kind);
    setError(null);
    const result = await action();
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.back();
  }

  function save(thenConfirm: boolean) {
    if (!priceValid || !lowestOfferValid) {
      setError(PRICE_RULE);
      return;
    }
    return run(thenConfirm ? "confirm" : "save", async () => {
      const saved = await saveListing(draft.id, { ...changes, price_pence: parsePrice(priceText) });
      const floor = saved.ok && lowestOfferPence !== lowestOffer ? await setLowestOffer(draft.id, lowestOfferPence) : saved;
      if (!floor.ok) {
        return floor;
      }
      const exempt = noChangeOfMind !== draft.no_change_of_mind_return ? await setChangeOfMindExempt(draft.id, noChangeOfMind) : floor;
      if (!exempt.ok) {
        return exempt;
      }
      const tagged = brandTag !== draft.brand_tag ? await setBrandTag(draft.id, brandTag) : exempt;
      if (!tagged.ok) {
        return tagged;
      }
      return saved.ok && thenConfirm ? confirmDraft(draft.id) : saved;
    });
  }

  return (
    <Frame title={isDraft ? "Check this piece" : "Edit listing"}>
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
      <TextRow label="Lowest offer you'll accept, £ (optional)" value={lowestOfferText} onChangeText={setLowestOfferText} keyboardType="decimal-pad" />
      {lowestOfferValid ? null : <FormError message={PRICE_RULE} />}
      <Text style={styles.hint}>Offers below this are blocked. Buyers never see it.</Text>
      {isBusiness ? (
        <>
          <View style={styles.switchRow}>
            <Switch
              accessibilityLabel="Can't be returned for a change of mind"
              value={noChangeOfMind}
              onValueChange={setNoChangeOfMind}
            />
            <Text style={styles.switchLabel}>Can&apos;t be returned for a change of mind</Text>
          </View>
          <Text style={styles.hint}>Only for pieces the law excludes, such as pierced earrings with a broken hygiene seal.</Text>
        </>
      ) : null}

      {profile?.is_verified_brand ? (
        <Section label="Brand tag (optional)" empty={false}>
          <View style={styles.chips}>
            {BRAND_TAGS.map((tag) => (
              <Chip
                key={tag.value}
                label={tag.label}
                selected={brandTag === tag.value}
                onPress={() => setBrandTagChoice(brandTag === tag.value ? null : tag.value)}
              />
            ))}
          </View>
        </Section>
      ) : null}

      <Section label="Delivery" empty={changes.delivery_speeds.length === 0}>
        <DeliverySpeeds
          speeds={changes.delivery_speeds}
          onChangeSpeeds={(delivery_speeds) => update({ delivery_speeds })}
          settings={settings}
          onChangeSettings={setSettings}
        />
      </Section>

      <FormError message={error} />
      {missing.length > 0 ? (
        <Text style={styles.missing}>
          Add {missing.join(", ").toLowerCase()} to {isDraft ? "list" : "save"} this piece.
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canConfirm || busy !== null, busy: busy === (isDraft ? "confirm" : "save") }}
        disabled={!canConfirm || busy !== null}
        onPress={() => save(isDraft)}
        style={[styles.darkPill, !canConfirm && styles.waiting]}
      >
        {busy === (isDraft ? "confirm" : "save") ? (
          <ActivityIndicator color={colors.background} />
        ) : (
          <Text style={styles.darkPillText}>{isDraft ? "Confirm and list" : "Save changes"}</Text>
        )}
      </Pressable>
      {isDraft ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy !== null, busy: busy === "save" }}
          disabled={busy !== null}
          onPress={() => save(false)}
          style={styles.outlinePill}
        >
          {busy === "save" ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.outlineText}>Save for later</Text>}
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy !== null, busy: busy === "availability" }}
          disabled={busy !== null}
          onPress={() => run("availability", () => setListingAvailable(draft.id, draft.status === "unavailable"))}
          style={styles.outlinePill}
        >
          {busy === "availability" ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={styles.outlineText}>{draft.status === "unavailable" ? "Put back on sale" : "Mark as unavailable"}</Text>
          )}
        </Pressable>
      )}
      {draft.status === "unavailable" ? <Text style={styles.missing}>Buyers can&apos;t see this piece while it&apos;s unavailable.</Text> : null}

      {confirmingDelete ? (
        <View style={styles.deleteRow}>
          <Text style={styles.deleteQuestion}>Delete this {thing}?</Text>
          <Pressable accessibilityRole="button" disabled={busy !== null} onPress={() => run("delete", () => deleteListing(draft.id))}>
            <Text style={styles.deleteLink}>Yes, delete</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(false)}>
            <Text style={styles.keepLink}>Keep it</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setConfirmingDelete(true)} style={styles.deleteRow}>
          <Text style={styles.deleteLink}>Delete {thing}</Text>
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
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  switchLabel: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  hint: {
    marginTop: -8,
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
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
    ...italicRoom,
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
