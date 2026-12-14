import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { AddressForm } from "@/components/delivery-speeds";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";
import { type DeliveryAddress, getLastAddress } from "@/lib/checkout";
import { getSellerSettings, type SellerSettings } from "@/lib/seller";
import { useSession } from "@/lib/session";

type Loaded = { settings: SellerSettings; delivery: DeliveryAddress | null };

/** A4: Settings → Addresses. The delivery address comes from the last checkout; sellers set where couriers collect. */
export default function AddressesScreen() {
  const userId = useSession().session?.user.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    Promise.all([getSellerSettings(userId), getLastAddress(userId)]).then(([settings, delivery]) => {
      if (!current) {
        return;
      }
      if (!settings.ok) {
        return setError(settings.message);
      }
      setLoaded({ settings: settings.value, delivery });
    });
    return () => {
      current = false;
    };
  }, [userId]);

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Addresses
        </Text>
        <FormError message={error} />
        {!loaded && !error ? <ActivityIndicator color={colors.ink} /> : null}
        {loaded ? (
          <>
            <Text style={styles.heading}>Delivery</Text>
            <Text style={styles.text}>
              {loaded.delivery
                ? `${loaded.delivery.name}, ${loaded.delivery.address}, ${loaded.delivery.town}, ${loaded.delivery.postcode}`
                : "You haven't ordered anything yet."}
            </Text>
            <Text style={styles.note}>Checkout fills in the address from your last order. You can change it there.</Text>

            <Text style={styles.heading}>Collection</Text>
            <AddressForm
              key={saved ?? "address"}
              settings={loaded.settings}
              note="Where couriers collect the pieces you sell."
              onSaved={(address, inLondon) => {
                setLoaded({
                  ...loaded,
                  settings: {
                    ...loaded.settings,
                    collection_address: address.address,
                    collection_town: address.town,
                    collection_postcode: address.postcode,
                    collection_in_london: inLondon,
                  },
                });
                setSaved(inLondon ? "Collection address saved." : "Collection address saved. It isn't in London, so you can't offer same day.");
              }}
            />
            {saved ? <Text style={styles.note}>{saved}</Text> : null}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 12,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.serifItalic,
    fontSize: 32,
    lineHeight: 36,
    color: colors.ink,
  },
  heading: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
