import { Image } from "expo-image";
import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, radius, WIDE_SCREEN } from "@/constants/theme";
import {
  availableItems,
  type BagGroup,
  type BagItem,
  getBag,
  groupBySeller,
  removeFromBag,
  saveForLater,
} from "@/lib/bag";
import { formatPrice, photoUrl } from "@/lib/listings";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; items: BagItem[] };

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
      getBag().then((result) => {
        if (current) {
          setState(result.ok ? { status: "loaded", items: result.value } : { status: "error", message: result.message });
        }
      });
      return () => {
        current = false;
      };
    }, []),
  );

  function dropFromList(listingId: string) {
    setState((now) =>
      now.status === "loaded" ? { status: "loaded", items: now.items.filter((item) => item.listing_id !== listingId) } : now,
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
                <View style={styles.card}>
                  <Text style={styles.empty}>Your bag is empty</Text>
                  <Link href="/shop" style={styles.link}>
                    Go to Shop
                  </Link>
                </View>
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
            {chosen ? <Summary group={chosen} wide={wide} /> : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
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
    <View style={[styles.card, styles.sellerCard, chosen && styles.cardChosen]}>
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

function Summary({ group, wide }: { group: BagGroup; wide: boolean }) {
  const items = availableItems(group);
  const subtotal = items.reduce((sum, item) => sum + (item.price_pence ?? 0), 0);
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
      <View style={styles.totalRow}>
        <Text style={styles.summaryPrice}>{items.length === 1 ? "1 piece" : `${items.length} pieces`}</Text>
        <Text style={styles.summaryPrice}>{formatPrice(subtotal)}</Text>
      </View>
      <Text style={styles.small}>Postage and the buyer protection fee are added at checkout.</Text>
      <View style={styles.checkout}>
        <Button
          label={`Check out ${group.sellerName.split(" ")[0]}’s ${items.length === 1 ? "piece" : "pieces"}`}
          onPress={() => router.push(`/checkout/${group.sellerId}`)}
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
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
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
  empty: {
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
});
