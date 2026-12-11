import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius } from "@/constants/theme";
import { formatPrice } from "@/lib/listings";
import {
  getPayouts,
  getSavedPayoutSetup,
  type Payout,
  type PayoutSetup,
  refreshPayoutSetup,
  startPayoutSetup,
  totalPence,
} from "@/lib/payouts";
import { useSession } from "@/lib/session";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; setup: PayoutSetup; payouts: Payout[] };

const SETUP_TEXT: Record<PayoutSetup, { title: string; body: string; button: string | null }> = {
  not_started: {
    title: "Set up payouts to get paid",
    body: "Stripe, our payments partner, checks your ID and takes your bank details, plus the tax details RALE has to share with HMRC. It takes about 5 minutes, and RALE never sees your bank details.",
    button: "Set up payouts",
  },
  in_progress: {
    title: "Finish setting up payouts",
    body: "Stripe still needs a few details, or is checking the ones you gave. Until then your sales can't be paid out.",
    button: "Carry on with Stripe",
  },
  ready: {
    title: "Payouts are set up",
    body: "Each sale is paid to your bank account 2 days after the buyer receives it.",
    button: null,
  },
};

export default function Payouts() {
  const userId = useSession().session?.user.id;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      // Show what RALE has saved straight away. Only ask Stripe (slower) while setup is unfinished,
      // since that's when it can change, such as right after the seller comes back from Stripe.
      Promise.all([getSavedPayoutSetup(userId), getPayouts(userId)]).then(async ([saved, payouts]) => {
        if (!current) {
          return;
        }
        if (!saved.ok) {
          setState({ status: "error", message: saved.message });
          return;
        }
        if (!payouts.ok) {
          setState({ status: "error", message: payouts.message });
          return;
        }
        setState({ status: "loaded", setup: saved.value, payouts: payouts.value });
        if (saved.value !== "in_progress") {
          return;
        }
        const fresh = await refreshPayoutSetup();
        if (current && fresh.ok) {
          setState({ status: "loaded", setup: fresh.value, payouts: payouts.value });
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  async function openStripe() {
    setBusy(true);
    setError(null);
    const returnUrl = Linking.createURL("/");
    const link = await startPayoutSetup(returnUrl.endsWith("/") ? returnUrl : `${returnUrl}/`);
    setBusy(false);
    if (!link.ok) {
      setError(link.message);
      return;
    }
    if (Platform.OS === "web") {
      window.location.assign(link.value);
    } else {
      // Coming back reloads this screen, which asks Stripe how far setup got.
      await WebBrowser.openAuthSessionAsync(link.value, Linking.createURL("/payouts"));
    }
  }

  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Payouts
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" ? (
          <>
            <SetupCard setup={state.setup} busy={busy} onPress={openStripe} />
            <FormError message={error} />
            <Totals payouts={state.payouts} />
            {state.payouts.map((payout) => (
              <PayoutRow key={payout.id} payout={payout} />
            ))}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function SetupCard({ setup, busy, onPress }: { setup: PayoutSetup; busy: boolean; onPress: () => void }) {
  const text = SETUP_TEXT[setup];
  return (
    <View style={[styles.card, setup !== "ready" && styles.cardHighlight]}>
      <Text style={styles.cardTitle}>{text.title}</Text>
      <Text style={styles.text}>{text.body}</Text>
      {text.button ? <Button label={text.button} onPress={onPress} busy={busy} /> : null}
    </View>
  );
}

function Totals({ payouts }: { payouts: Payout[] }) {
  return (
    <View style={styles.totals}>
      <View style={[styles.card, styles.total]}>
        <Text style={styles.small}>Pending</Text>
        <Text style={styles.amount}>{formatPrice(totalPence(payouts, "pending"))}</Text>
      </View>
      <View style={[styles.card, styles.total]}>
        <Text style={styles.small}>Paid</Text>
        <Text style={styles.amount}>{formatPrice(totalPence(payouts, "sent"))}</Text>
      </View>
    </View>
  );
}

function PayoutRow({ payout }: { payout: Payout }) {
  const when =
    payout.status === "sent" && payout.sent_at
      ? `Paid ${new Date(payout.sent_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
      : "Pending: paid 2 days after delivery";
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.text}>{payout.order ? `Order ${payout.order.order_number}` : "Order"}</Text>
        <Text style={styles.small}>{when}</Text>
      </View>
      <Text style={styles.text}>{formatPrice(payout.amount_pence)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 48,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 34,
    lineHeight: 40,
    color: colors.ink,
  },
  card: {
    gap: 10,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardHighlight: {
    borderWidth: 1,
    borderColor: colors.ink,
  },
  cardTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    lineHeight: 32,
    color: colors.ink,
  },
  totals: {
    flexDirection: "row",
    gap: 10,
  },
  total: {
    flex: 1,
    gap: 4,
  },
  amount: {
    fontFamily: fonts.body,
    fontSize: 26,
    color: colors.ink,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
  },
});
