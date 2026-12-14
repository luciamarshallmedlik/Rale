import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { colors, fonts, radius } from "@/constants/theme";
import { DELIVERY_SPEEDS, type DeliverySpeed } from "@/lib/listings";
import { type CollectionAddress, formatPostcode, type SellerSettings, setCollectionAddress } from "@/lib/seller";

type Props = {
  speeds: DeliverySpeed[];
  onChangeSpeeds: (speeds: DeliverySpeed[]) => void;
  settings: SellerSettings;
  onChangeSettings: (settings: SellerSettings) => void;
};

const NOT_VERIFIED = "Same day is only for verified sellers. You can offer next day and standard.";
const LONDON_NOTE = "Same day is for pieces collected in London. Add the address couriers collect from.";
const NOT_LONDON = "That address isn't in London, so same day isn't available. You can still offer next day and standard.";

/** S5: next day and standard for everyone; same day for verified sellers whose collection address is in London. */
export function DeliverySpeeds({ speeds, onChangeSpeeds, settings, onChangeSettings }: Props) {
  const [editingAddress, setEditingAddress] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function toggle(speed: DeliverySpeed) {
    if (speeds.includes(speed)) {
      onChangeSpeeds(speeds.filter((value) => value !== speed));
    } else if (speed === "same_day" && !settings.can_offer_same_day) {
      setNotice(NOT_VERIFIED);
    } else if (speed === "same_day" && !settings.collection_in_london) {
      setNotice(null);
      setEditingAddress(true);
    } else {
      onChangeSpeeds([...speeds, speed]);
    }
  }

  function saved(address: CollectionAddress, inLondon: boolean) {
    onChangeSettings({
      ...settings,
      collection_address: address.address.trim(),
      collection_town: address.town.trim(),
      collection_postcode: formatPostcode(address.postcode),
      collection_in_london: inLondon,
    });
    if (inLondon && settings.can_offer_same_day && !speeds.includes("same_day")) {
      onChangeSpeeds([...speeds, "same_day"]);
    } else if (!inLondon) {
      onChangeSpeeds(speeds.filter((value) => value !== "same_day"));
    }
    setNotice(inLondon ? null : NOT_LONDON);
    setEditingAddress(false);
  }

  return (
    <View style={styles.container}>
      <View style={styles.chips}>
        {DELIVERY_SPEEDS.map((option) => (
          <Chip key={option.speed} label={option.label} selected={speeds.includes(option.speed)} onPress={() => toggle(option.speed)} />
        ))}
      </View>
      {editingAddress ? (
        <AddressForm settings={settings} onSaved={saved} onCancel={() => setEditingAddress(false)} />
      ) : (
        <>
          {notice ? <Text style={styles.note}>{notice}</Text> : null}
          {settings.collection_postcode ? (
            <View style={styles.collectionRow}>
              <Text style={styles.note}>Couriers collect from {settings.collection_postcode}.</Text>
              <Pressable accessibilityRole="button" onPress={() => setEditingAddress(true)}>
                <Text style={styles.link}>Change address</Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

type AddressFormProps = {
  settings: SellerSettings;
  note?: string;
  onSaved: (address: CollectionAddress, inLondon: boolean) => void;
  onCancel?: () => void;
};

/** The address couriers collect from. Saving it says whether it's in London. */
export function AddressForm({ settings, note = LONDON_NOTE, onSaved, onCancel }: AddressFormProps) {
  const [address, setAddress] = useState<CollectionAddress>({
    address: settings.collection_address ?? "",
    town: settings.collection_town ?? "",
    postcode: settings.collection_postcode ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await setCollectionAddress(address);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onSaved(address, result.value);
  }

  return (
    <View style={styles.form}>
      <Text style={styles.formLabel}>Collection address</Text>
      <Text style={styles.note}>{note}</Text>
      <TextInput
        accessibilityLabel="Address"
        placeholder="Address"
        value={address.address}
        onChangeText={(text) => setAddress({ ...address, address: text })}
        maxLength={200}
        autoComplete="street-address"
        style={styles.input}
        placeholderTextColor={colors.muted}
      />
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel="Town or city"
          placeholder="Town or city"
          value={address.town}
          onChangeText={(text) => setAddress({ ...address, town: text })}
          maxLength={60}
          style={[styles.input, styles.half]}
          placeholderTextColor={colors.muted}
        />
        <TextInput
          accessibilityLabel="Postcode"
          placeholder="Postcode"
          value={address.postcode}
          onChangeText={(text) => setAddress({ ...address, postcode: text })}
          maxLength={8}
          autoCapitalize="characters"
          autoComplete="postal-code"
          style={[styles.input, styles.half]}
          placeholderTextColor={colors.muted}
        />
      </View>
      <FormError message={error} />
      <View style={styles.formButtons}>
        {onCancel ? (
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={save}
          style={styles.savePill}
        >
          {busy ? <ActivityIndicator color={colors.background} /> : <Text style={styles.saveText}>Save address</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  collectionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  link: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  form: {
    gap: 8,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  formLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.photo,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  inputRow: {
    flexDirection: "row",
    gap: 8,
  },
  half: {
    flex: 1,
  },
  formButtons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  cancel: {
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  cancelText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  savePill: {
    minHeight: 50,
    minWidth: 150,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  saveText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.background,
  },
});
