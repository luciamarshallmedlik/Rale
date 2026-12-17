import { Image } from "expo-image";
import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { buyerProtectionFee } from "../../../supabase/functions/create-checkout/pricing";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { EXAMPLE_OPACITY, ExampleTag } from "@/components/example-tag";
import { PageHeader } from "@/components/page-header";
import { EXAMPLE_BAG } from "@/constants/examples";
import { colors, fonts, italicRoom, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  availableItems,
  type BagGroup,
  type BagItem,
  getBag,
  groupBySeller,
  removeFromBag,
  saveForLater,
} from "@/lib/bag";
import { sharedSpeeds } from "@/lib/checkout";
import { type DeliverySpeed, deliveryLabel, formatPrice, getPostagePrices, photoUrl, type PostagePrices } from "@/lib/listings";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; items: BagItem[]; postage: PostagePrices };

export default function Bag() {
  const { session } = useSession();
  const userId = session?.user.id;
  const wide = useWindowDimensions().width >= WIDE_SCREEN;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [chosenSellerId, setChosenSellerId] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      Promise.all([getBag(), getPostagePrices()]).then(([bag, postage]) => {
        if (!current) {
          return;
        }
        if (!bag.ok) {
          return setState({ status: "error", message: bag.message });
        }
        // Postage prices only help pick a speed here; checkout loads them again, so the bag still works without them.
        setState({ status: "loaded", items: bag.value, postage: postage.ok ? postage.value : {} });
      });
      return () => {
        current = false;
      };
    }, []),
  );

  function dropFromList(listingId: string) {
    setState((now) =>
      now.status === "loaded" ? { ...now, items: now.items.filter((item) => item.listing_id !== listingId) } : now,
    );
  }

  async function remove(item: BagItem) {
    const result = await removeFromBag(item.listing_id);
    setError(result.ok ? null : result.message);
    if (result.ok) {
      dropFromList(item.listing_id);
    }
  }

  async function keepForLater(item: BagItem) {
    if (!userId) {
      return;
    }
    const result = await saveForLater(userId, item.listing_id);
    setError(result.ok ? null : result.message);
    if (result.ok) {
      dropFromList(item.listing_id);
      setSavedCount((count) => count + 1);
    }
  }

  const groups = state.status === "loaded" ? groupBySeller(state.items) : [];
  const buyable = groups.filter((group) => availableItems(group).length > 0);
  const chosen = buyable.find((group) => group.sellerId === chosenSellerId) ?? buyable[0] ?? null;

  return (
    <ScrollView style={styles.screen}>
      <PageHeader showBack />
      <View style={[styles.content, wide && styles.contentWide]}>
        <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>
          Your <Text style={[styles.titleItalic, wide && styles.titleItalicWide]}>bag</Text>
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" ? (
          <View style={[styles.columns, wide && styles.columnsWide]}>
            <View style={styles.list}>
              {groups.length > 0 ? (
                <Text style={styles.note}>Check out one seller at a time. Pieces from the same seller share postage.</Text>
              ) : (
                <>
                  <View style={[styles.card, styles.emptyCard]}>
                    <Text style={styles.empty}>Your bag is empty</Text>
                    <Text style={styles.small}>Pieces you add show here, grouped by seller so they share postage.</Text>
                    <Link href="/shop" style={styles.link}>
                      Go to Shop
                    </Link>
                  </View>
                  <View style={styles.exampleStart}>
                    <ExampleTag inline />
                  </View>
                  <ExampleBag />
                </>
              )}
              <FormError message={error} />
              {groups.map((group) => (
                <SellerCard
                  key={group.sellerId}
                  group={group}
                  chosen={chosen?.sellerId === group.sellerId}
                  onChoose={() => setChosenSellerId(group.sellerId)}
                  onRemove={remove}
                  onSaveForLater={keepForLater}
                />
              ))}
              {savedCount > 0 ? (
                <Text style={styles.note}>
                  {savedCount} saved for later ·{" "}
                  <Link href="/wardrobe?tab=Saved" style={styles.link}>
                    see in Saved
                  </Link>
                </Text>
              ) : null}
            </View>
            {chosen && state.status === "loaded" ? <Summary key={chosen.sellerId} group={chosen} postage={state.postage} wide={wide} /> : null}
            {groups.length === 0 ? <ExampleSummary wide={wide} /> : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" } as const;
// Sellers I'm not checking out are faded, so the one I'm paying for stands out.
const UNCHOSEN_OPACITY = 0.45;

/** Faded example sellers and pieces from the prototype, until my bag has pieces. Nothing in them can be tapped. */
function ExampleBag() {
  return (
    <View style={styles.list} {...hidden}>
      {EXAMPLE_BAG.map((example, index) => (
        <View
          key={example.seller}
          style={[styles.card, styles.sellerCard, index === 0 && styles.cardChosen, { opacity: index === 0 ? EXAMPLE_OPACITY : EXAMPLE_OPACITY * UNCHOSEN_OPACITY }]}
        >
          <View style={styles.sellerRow}>
            <View style={styles.radio}>{index === 0 ? <View style={styles.radioDot} /> : null}</View>
            <Image source={example.avatar} contentFit="cover" style={styles.exampleAvatar} />
            <Text style={styles.sellerName}>{example.seller}</Text>
            <Text style={styles.small}>Secondhand</Text>
          </View>
          {example.pieces.map((piece) => (
            <View key={piece.title} style={styles.row}>
              {piece.photo ? <Image source={piece.photo} contentFit="cover" style={styles.photo} /> : <View style={styles.photo} />}
              <View style={styles.rowText}>
                <Text style={styles.itemTitle}>{piece.title}</Text>
                <Text style={styles.small}>{piece.size}</Text>
                <Text style={[styles.laterLabel, styles.later]}>Save for later</Text>
              </View>
              <Text style={styles.price}>{piece.price}</Text>
              <View style={styles.remove}>
                <Icon name="close" size={14} color={colors.ink} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** The summary beside the faded examples: the first example seller's pieces, with standard delivery. */
function ExampleSummary({ wide }: { wide: boolean }) {
  const [first] = EXAMPLE_BAG;
  return (
    <View style={[styles.card, styles.summary, wide && styles.summaryWide, { opacity: EXAMPLE_OPACITY }]} {...hidden}>
      <Text style={styles.small}>From {first.seller}</Text>
      {first.pieces.map((piece) => (
        <View key={piece.title} style={styles.summaryItem}>
          {piece.photo ? <Image source={piece.photo} contentFit="cover" style={styles.thumb} /> : <View style={styles.thumb} />}
          <Text style={styles.summaryTitle}>{piece.title}</Text>
          <Text style={styles.summaryPrice}>{piece.price}</Text>
        </View>
      ))}
      <View style={styles.divider} />
      <Text style={styles.summaryPrice}>Delivery</Text>
      <View style={styles.speeds}>
        <View style={[styles.speed, styles.speedChosen]}>
          <Text style={[styles.speedLabel, styles.speedLabelChosen]}>Standard · £3.50</Text>
        </View>
        <View style={styles.speed}>
          <Text style={styles.speedLabel}>Next day · £5.95</Text>
        </View>
      </View>
      <View style={styles.divider} />
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>2 pieces</Text>
        <Text style={styles.summaryPrice}>£38.00</Text>
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>Delivery</Text>
        <Text style={styles.summaryPrice}>£3.50</Text>
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>RALE service fee</Text>
        <Text style={styles.summaryPrice}>{formatPrice(buyerProtectionFee(3800))}</Text>
      </View>
      <View style={[styles.totalRow, styles.grandTotal]}>
        <Text style={styles.total}>Total</Text>
        <Text style={styles.total}>{formatPrice(3800 + 350 + buyerProtectionFee(3800))}</Text>
      </View>
      <View style={[styles.checkout, styles.exampleButton]}>
        <Text style={styles.exampleButtonLabel}>Pay Now</Text>
      </View>
    </View>
  );
}

type SellerCardProps = {
  group: BagGroup;
  chosen: boolean;
  onChoose: () => void;
  onRemove: (item: BagItem) => void;
  onSaveForLater: (item: BagItem) => void;
};

function SellerCard({ group, chosen, onChoose, onRemove, onSaveForLater }: SellerCardProps) {
  const canChoose = availableItems(group).length > 0;
  return (
    <View style={[styles.card, styles.sellerCard, chosen ? styles.cardChosen : { opacity: UNCHOSEN_OPACITY }]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={`Check out ${group.sellerName}`}
        accessibilityState={{ checked: chosen, disabled: !canChoose }}
        disabled={!canChoose}
        onPress={onChoose}
        style={styles.sellerRow}
      >
        <View style={styles.radio}>{chosen ? <View style={styles.radioDot} /> : null}</View>
        <Avatar path={group.sellerAvatarPath} name={group.sellerName} size={30} />
        <Text style={styles.sellerName}>{group.sellerName}</Text>
        <Text style={styles.small}>{group.sellerIsBrand ? "Brand" : "Secondhand"}</Text>
      </Pressable>
      {group.items.map((item) => (
        <BagRow key={item.listing_id} item={item} onRemove={() => onRemove(item)} onSaveForLater={() => onSaveForLater(item)} />
      ))}
    </View>
  );
}

function BagRow({ item, onRemove, onSaveForLater }: { item: BagItem; onRemove: () => void; onSaveForLater: () => void }) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${item.title}`}
        onPress={() => router.push(`/listing/${item.listing_id}`)}
        style={[styles.photo, !item.available && styles.faded]}
      >
        {item.front_photo_path ? (
          <Image source={photoUrl(item.front_photo_path)} contentFit="cover" style={StyleSheet.absoluteFill} />
        ) : null}
      </Pressable>
      <View style={styles.rowText}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        <Text style={styles.small}>{item.available ? `Size ${item.size}` : "No longer available"}</Text>
        {item.available ? (
          <Pressable accessibilityRole="button" onPress={onSaveForLater} style={styles.later}>
            <Text style={styles.laterLabel}>Save for later</Text>
          </Pressable>
        ) : null}
      </View>
      {item.available && item.price_pence !== null ? <Text style={styles.price}>{formatPrice(item.price_pence)}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.title}`} onPress={onRemove} style={styles.remove}>
        <Icon name="close" size={14} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function Summary({ group, postage, wide }: { group: BagGroup; postage: PostagePrices; wide: boolean }) {
  const items = availableItems(group);
  const subtotal = items.reduce((sum, item) => sum + (item.price_pence ?? 0), 0);
  // A preview from the server's own formula; checkout works out the amount actually charged.
  const serviceFee = buyerProtectionFee(subtotal);
  const speeds = sharedSpeeds(items, new Date());
  const [speed, setSpeed] = useState<DeliverySpeed | null>(speeds.includes("standard") ? "standard" : (speeds[0] ?? null));
  const delivery = speed === null ? undefined : postage[speed];
  return (
    <View style={[styles.card, styles.summary, wide && styles.summaryWide]}>
      <Text style={styles.small}>From {group.sellerName}</Text>
      {items.map((item) => (
        <View key={item.listing_id} style={styles.summaryItem}>
          {item.front_photo_path ? (
            <Image source={photoUrl(item.front_photo_path)} contentFit="cover" style={styles.thumb} />
          ) : (
            <View style={styles.thumb} />
          )}
          <Text style={styles.summaryTitle}>{item.title}</Text>
          <Text style={styles.summaryPrice}>{item.price_pence === null ? "" : formatPrice(item.price_pence)}</Text>
        </View>
      ))}
      <View style={styles.divider} />
      <Text style={styles.summaryPrice}>Delivery</Text>
      {speeds.length === 0 ? (
        <Text style={styles.small}>These pieces don&apos;t share a delivery speed. Check them out separately.</Text>
      ) : (
        <View style={styles.speeds}>
          {speeds.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: speed === option }}
              onPress={() => setSpeed(option)}
              style={[styles.speed, speed === option && styles.speedChosen]}
            >
              <Text style={[styles.speedLabel, speed === option && styles.speedLabelChosen]}>
                {postage[option] === undefined ? deliveryLabel(option) : `${deliveryLabel(option)} · ${formatPrice(postage[option] ?? 0)}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {speed === "same_day" || speed === "next_day" ? (
        <Text style={styles.small}>{group.sellerName.split(" ")[0]} accepts {deliveryLabel(speed).toLowerCase()} first, then you pay.</Text>
      ) : null}
      <View style={styles.divider} />
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>{items.length === 1 ? "1 piece" : `${items.length} pieces`}</Text>
        <Text style={styles.summaryPrice}>{formatPrice(subtotal)}</Text>
      </View>
      {delivery !== undefined ? (
        <View style={styles.totalRow}>
          <Text style={styles.summaryPrice}>Delivery</Text>
          <Text style={styles.summaryPrice}>{formatPrice(delivery)}</Text>
        </View>
      ) : null}
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>RALE service fee</Text>
        <Text style={styles.summaryPrice}>{formatPrice(serviceFee)}</Text>
      </View>
      {delivery !== undefined ? (
        <View style={[styles.totalRow, styles.grandTotal]}>
          <Text style={styles.total}>Total</Text>
          <Text style={styles.total}>{formatPrice(subtotal + delivery + serviceFee)}</Text>
        </View>
      ) : null}
      <View style={styles.checkout}>
        <Button
          label="Pay Now"
          disabled={speed === null}
          onPress={() => router.push(speed ? `/checkout/${group.sellerId}?speed=${speed}` : `/checkout/${group.sellerId}`)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 32,
  },
  contentWide: {
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 96,
    width: "100%",
    maxWidth: 1160,
    alignSelf: "center",
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 34,
    lineHeight: 40,
    textTransform: "uppercase",
    color: colors.ink,
  },
  titleWide: {
    fontSize: 44,
    lineHeight: 52,
  },
  titleItalic: {
    fontFamily: fonts.serifItalic,
    fontSize: 1.2 * 34,
    textTransform: "none",
  },
  titleItalicWide: {
    fontSize: 1.2 * 44,
  },
  columns: {
    gap: 20,
  },
  columnsWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 28,
  },
  exampleStart: { marginTop: 14 },
  emptyCard: { gap: 8 },
  list: {
    flex: 1,
    gap: 10,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  card: {
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  sellerCard: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderWidth: 1,
    borderColor: "#E5DFD5",
  },
  cardChosen: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
  exampleAvatar: { width: 30, height: 30, borderRadius: 15 },
  exampleButton: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.ink },
  exampleButtonLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.background },
  empty: {
    ...italicRoom,
    fontFamily: fonts.serifItalic,
    fontSize: 28,
    color: colors.ink,
  },
  link: {
    marginTop: 12,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  sellerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 10,
  },
  radio: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 12,
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.ink,
  },
  sellerName: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  photo: {
    width: 76,
    aspectRatio: 3 / 4,
    overflow: "hidden",
    borderRadius: radius.photo,
    backgroundColor: colors.placeholder,
  },
  faded: {
    opacity: 0.5,
  },
  rowText: {
    flex: 1,
    gap: 3,
  },
  itemTitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  later: {
    alignSelf: "flex-start",
    marginTop: 3,
    minHeight: 28,
    justifyContent: "center",
  },
  laterLabel: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.ink,
    textDecorationLine: "underline",
  },
  price: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  remove: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "#F1EDE6",
  },
  summary: {
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  summaryWide: {
    width: 360,
  },
  summaryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  thumb: {
    width: 40,
    aspectRatio: 3 / 4,
    borderRadius: 6,
    backgroundColor: colors.placeholder,
  },
  summaryTitle: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  summaryPrice: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  divider: {
    height: 1,
    marginVertical: 6,
    backgroundColor: colors.divider,
  },
  checkout: {
    marginTop: 6,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  grandTotal: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  total: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  speeds: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  speed: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  speedChosen: {
    backgroundColor: colors.ink,
  },
  speedLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.ink,
  },
  speedLabelChosen: {
    color: colors.background,
  },
});
