import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts } from "@/constants/theme";
import { parsePrice } from "@/lib/drafts";
import { formatPrice, getListing, type ListingDetail } from "@/lib/listings";
import { makeOffer, suggestedOffers } from "@/lib/offers";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; listing: ListingDetail | null };

/** M1: a buyer offers a lower price on a live piece. */
export default function MakeOffer() {
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const [loaded, setLoaded] = useState<{ id: string; state: LoadState } | null>(null);

  useEffect(() => {
    let current = true;
    getListing(listingId).then((result) => {
      if (current) {
        setLoaded({ id: listingId, state: result.ok ? { status: "loaded", listing: result.value } : { status: "error", message: result.message } });
      }
    });
    return () => {
      current = false;
    };
  }, [listingId]);

  const state: LoadState = loaded?.id === listingId ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Make an offer
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.listing?.price_pence ? <Text style={styles.text}>This piece isn&apos;t available.</Text> : null}
        {state.status === "loaded" && state.listing?.price_pence ? <OfferForm listing={state.listing} pricePence={state.listing.price_pence} /> : null}
      </View>
    </ScrollView>
  );
}

function OfferForm({ listing, pricePence }: { listing: ListingDetail; pricePence: number }) {
  const [amountText, setAmountText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = parsePrice(amountText);

  async function send() {
    if (amount === null) {
      setError("Enter an amount in pounds and pence.");
      return;
    }
    if (amount >= pricePence) {
      setError("Offers need to be below the price.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await makeOffer(listing.id, amount);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.replace(`/offer/${result.value}`);
  }

  return (
    <>
      <Text style={styles.text}>
        {listing.title}, {formatPrice(pricePence)}
      </Text>
      <View style={styles.suggestions}>
        {suggestedOffers(pricePence).map((pence) => {
          const chosen = amount === pence;
          return (
            <Pressable
              key={pence}
              accessibilityRole="button"
              accessibilityState={{ selected: chosen }}
              onPress={() => setAmountText(String(pence / 100))}
              style={[styles.suggestion, chosen && styles.suggestionChosen]}
            >
              <Text style={[styles.suggestionAmount, chosen && styles.suggestionAmountChosen]}>{formatPrice(pence)}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextField label="Your own amount, £" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" />
      <FormError message={error} />
      <Button label={amount ? `Send offer of ${formatPrice(amount)}` : "Send offer"} onPress={send} busy={busy} />
      <Text style={styles.note}>The seller has 48 hours to accept, counter or decline. If they accept, the piece is held for you for 24 hours.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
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
  text: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  suggestions: {
    flexDirection: "row",
    gap: 8,
  },
  suggestion: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 14,
  },
  suggestionChosen: {
    backgroundColor: colors.ink,
  },
  suggestionAmount: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    lineHeight: 32,
    color: colors.ink,
  },
  suggestionAmountChosen: {
    color: colors.background,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 12,
    textAlign: "center",
    color: colors.muted,
  },
});
