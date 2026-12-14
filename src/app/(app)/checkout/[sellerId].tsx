import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { TextField } from "@/components/text-field";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import { availableItems, type BagGroup, getBag, groupBySeller } from "@/lib/bag";
import {
  type CheckoutProblem,
  type CheckoutStarted,
  type DeliveryAddress,
  formatArrival,
  getLastAddress,
  openPaymentPage,
  sameDayOpen,
  sendRequest,
  startCheckout,
} from "@/lib/checkout";
import { DELIVERY_SPEEDS, type DeliverySpeed, formatPrice, getPostagePrices, type PostagePrices } from "@/lib/listings";
import { formatPostcode } from "@/lib/seller";
import { useSession } from "@/lib/session";

type Loaded = { group: BagGroup | null; postage: PostagePrices; address: DeliveryAddress | null };
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; value: Loaded };

const EMPTY_ADDRESS: DeliveryAddress = { name: "", address: "", town: "", postcode: "" };

export default function Checkout() {
  const { sellerId } = useLocalSearchParams<{ sellerId: string }>();
  const userId = useSession().session?.user.id;
  const [loaded, setLoaded] = useState<{ sellerId: string; state: LoadState } | null>(null);

  useEffect(() => {
    if (!userId) {
      return;
    }
    let current = true;
    loadCheckout(userId, sellerId).then((state) => {
      if (current) {
        setLoaded({ sellerId, state });
      }
    });
    return () => {
      current = false;
    };
  }, [userId, sellerId]);

  const state: LoadState = loaded?.sellerId === sellerId ? loaded.state : { status: "loading" };
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Check<Text style={styles.titleItalic}>out</Text>
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && !state.value.group ? (
          <View style={styles.card}>
            <Text style={styles.text}>There&apos;s nothing from this seller left to buy in your bag.</Text>
            <Button label="Back to bag" variant="secondary" onPress={() => router.replace("/bag")} />
          </View>
        ) : null}
        {state.status === "loaded" && state.value.group ? (
          <CheckoutSteps key={sellerId} group={state.value.group} postage={state.value.postage} lastAddress={state.value.address} />
        ) : null}
      </View>
    </ScrollView>
  );
}

async function loadCheckout(userId: string, sellerId: string): Promise<LoadState> {
  const [bag, postage, address] = await Promise.all([getBag(), getPostagePrices(), getLastAddress(userId)]);
  if (!bag.ok) {
    return { status: "error", message: bag.message };
  }
  if (!postage.ok) {
    return { status: "error", message: postage.message };
  }
  const group = groupBySeller(bag.value).find((each) => each.sellerId === sellerId);
  const buyable = group && availableItems(group).length > 0 ? { ...group, items: availableItems(group) } : null;
  return { status: "loaded", value: { group: buyable, postage: postage.value, address } };
}

type StepsProps = { group: BagGroup; postage: PostagePrices; lastAddress: DeliveryAddress | null };

function CheckoutSteps({ group, postage, lastAddress }: StepsProps) {
  const wide = useWindowDimensions().width >= WIDE_SCREEN;
  // Only speeds every piece offers, and same day only before 2pm. Same day also needs a London address, which the server checks.
  const speeds = DELIVERY_SPEEDS.filter(
    ({ speed }) => group.items.every((item) => item.delivery_speeds.includes(speed)) && (speed !== "same_day" || sameDayOpen(new Date())),
  );
  const [speed, setSpeed] = useState<DeliverySpeed | null>(speeds.find(({ speed: s }) => s === "next_day")?.speed ?? speeds[0]?.speed ?? null);
  const [address, setAddress] = useState<DeliveryAddress>(lastAddress ?? EMPTY_ADDRESS);
  const [started, setStarted] = useState<CheckoutStarted | null>(null);
  const [problem, setProblem] = useState<CheckoutProblem | null>(null);
  const [busy, setBusy] = useState(false);

  function update(key: keyof DeliveryAddress) {
    return (value: string) => setAddress((now) => ({ ...now, [key]: value }));
  }

  async function review() {
    if (!speed) {
      return;
    }
    setBusy(true);
    setProblem(null);
    const returnUrl = Linking.createURL("/");
    const result = await startCheckout({
      listingIds: group.items.map((item) => item.listing_id),
      deliverySpeed: speed,
      address,
      returnUrl: returnUrl.endsWith("/") ? returnUrl : `${returnUrl}/`,
    });
    setBusy(false);
    if (result.ok) {
      setStarted(result.value);
    } else {
      setProblem(result.problem);
    }
  }

  async function pay(checkout: CheckoutStarted) {
    if (checkout.checkoutUrl) {
      await openPaymentPage(checkout.checkoutUrl, checkout.orderId);
    }
  }

  async function request(checkout: CheckoutStarted) {
    setBusy(true);
    setProblem(null);
    const result = await sendRequest(checkout.orderId);
    setBusy(false);
    if (!result.ok) {
      setProblem({ message: result.message, unavailable: [] });
      return;
    }
    router.replace(`/order/${checkout.orderId}`);
  }

  const firstName = group.sellerName.split(" ")[0];
  const pieceCount = group.items.length === 1 ? "1 piece" : `${group.items.length} pieces`;

  return (
    <View style={[styles.card, wide && styles.cardWide]}>
      <View style={styles.steps}>
        <Text style={[styles.step, !started && styles.stepOn]}>Delivery</Text>
        <Text style={styles.stepLine}>·</Text>
        <Text style={[styles.step, started && styles.stepOn]}>Review and pay</Text>
      </View>
      <Text style={styles.small}>
        {pieceCount} from {group.sellerName}
      </Text>

      {started ? (
        <>
          <Text style={styles.label}>Delivery</Text>
          <Text style={styles.text}>
            {address.name}, {address.address}, {address.town}, {formatPostcode(address.postcode)}
          </Text>
          <Text style={styles.small}>Arrives {formatArrival(started.arrivesOn)}</Text>
          <View style={styles.divider} />
          {group.items.map((item) => (
            <Row key={item.listing_id} label={item.title} pence={item.price_pence ?? 0} />
          ))}
          <Row label="Postage" pence={started.postagePence} />
          <Row label="Buyer protection fee" pence={started.feePence} />
          <View style={styles.divider} />
          <Row label="Total" pence={started.totalPence} large />
          {started.isRequest ? (
            <>
              <Text style={styles.small}>
                {firstName} needs to accept {speed === "same_day" ? "same day" : "next day"} delivery first. Once they do, you&apos;ll
                have an hour to pay on Stripe&apos;s secure page. Your pieces are held for you until then.
              </Text>
              <Button label="Send request" onPress={() => request(started)} busy={busy} />
            </>
          ) : (
            <>
              <Text style={styles.small}>
                You&apos;ll pay on Stripe&apos;s secure page, with Apple Pay, Google Pay or card. {firstName} gets the full price of
                every piece.
              </Text>
              <Button label={`Pay ${formatPrice(started.totalPence)}`} onPress={() => pay(started)} />
            </>
          )}
          <Button label="Change delivery" variant="secondary" onPress={() => setStarted(null)} />
        </>
      ) : (
        <>
          <Text style={styles.label}>Deliver to</Text>
          <TextField label="Full name" value={address.name} onChangeText={update("name")} autoComplete="name" />
          <TextField label="Address" value={address.address} onChangeText={update("address")} autoComplete="street-address" />
          <TextField label="Town or city" value={address.town} onChangeText={update("town")} />
          <TextField
            label="Postcode"
            value={address.postcode}
            onChangeText={update("postcode")}
            autoCapitalize="characters"
            autoComplete="postal-code"
          />
          <Text style={styles.label}>Delivery speed</Text>
          <View style={styles.speeds}>
            {speeds.map((option) => (
              <Chip
                key={option.speed}
                label={postage[option.speed] === undefined ? option.label : `${option.label} · ${formatPrice(postage[option.speed] ?? 0)}`}
                selected={speed === option.speed}
                onPress={() => setSpeed(option.speed)}
              />
            ))}
          </View>
          {speeds.length === 0 ? (
            <Text style={styles.small}>These pieces don&apos;t share a delivery speed. Check them out separately.</Text>
          ) : null}
          <Button label="Review order" onPress={review} busy={busy} disabled={!speed} />
        </>
      )}
      {problem ? (
        <FormError
          message={problem.unavailable.length > 0 ? `${problem.message} ${problem.unavailable.join(", ")}.` : problem.message}
        />
      ) : null}
    </View>
  );
}

function Row({ label, pence, large }: { label: string; pence: number; large?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.text, styles.rowLabel, large && styles.large]}>{label}</Text>
      <Text style={[styles.text, large && styles.large]}>{formatPrice(pence)}</Text>
    </View>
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
  titleItalic: {
    fontFamily: fonts.serifItalic,
    fontSize: 1.2 * 34,
  },
  card: {
    gap: 12,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  cardWide: {
    padding: 28,
  },
  steps: {
    flexDirection: "row",
    gap: 8,
  },
  step: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  stepOn: {
    color: colors.ink,
  },
  stepLine: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.chipLine,
  },
  label: {
    marginTop: 6,
    fontFamily: fonts.body,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.muted,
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
  speeds: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowLabel: {
    flex: 1,
  },
  large: {
    fontSize: 17,
  },
});
