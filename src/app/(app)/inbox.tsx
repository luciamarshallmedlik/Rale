import { Image } from "expo-image";
import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ConversationList } from "@/components/conversation-list";
import { ConversationPanel } from "@/components/conversation-thread";
import { ExampleThread } from "@/components/example-conversations";
import { ExampleNotifications } from "@/components/example-notifications";
import { EXAMPLE_NOTIFICATIONS, EXAMPLE_OFFERS_RECEIVED } from "@/constants/examples";
import { Avatar } from "@/components/avatar";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts, italicRoom, WIDE_SCREEN, widePage } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import {
  getNotifications,
  isOfferKind,
  isModerationKind,
  isSocialKind,
  occasionMatchMessage,
  isTaxKind,
  markNotificationsRead,
  type Notification,
  notificationLink,
  notificationMessage,
  moderationMessage,
  offerMessage,
  priceDropMessage,
  socialMessage,
  taxMessage,
  timeAgo,
} from "@/lib/notifications";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; notifications: Notification[] };

type Tab = "messages" | "notifications";
const TABS: { key: Tab; label: string }[] = [
  { key: "messages", label: "Messages" },
  { key: "notifications", label: "Notifications" },
];

export default function Inbox() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [tab, setTab] = useState<Tab>("messages");
  const [openId, setOpenId] = useState<string | null>(null);
  const [hasConversations, setHasConversations] = useState<boolean | null>(null);
  const isWide = useWindowDimensions().width >= WIDE_SCREEN;

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      getNotifications().then((result) => {
        if (!current) {
          return;
        }
        if (!result.ok) {
          setState({ status: "error", message: result.message });
          return;
        }
        setState({ status: "loaded", notifications: result.value });
        markNotificationsRead(userId);
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  const now = new Date();
  const notifications = state.status === "loaded" ? state.notifications : [];
  const offersReceived = notifications.filter(isOfferReceived);
  const everythingElse = notifications.filter((notification) => !isOfferReceived(notification));
  return (
    <ScrollView style={styles.screen}>
      <PageHeader showBack />
      <View style={[styles.page, isWide && styles.pageWide]}>
      <View style={[styles.content, isWide && styles.contentWide]}>
        <Text accessibilityRole="header" style={styles.title}>
          Inbox
        </Text>
        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map(({ key, label }) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              onPress={() => setTab(key)}
              style={[styles.tab, tab === key && styles.tabChosen]}
            >
              <Text style={styles.tabLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {tab === "messages" ? (
          <ConversationList myId={userId} selectedId={isWide ? openId : null} onOpen={isWide ? setOpenId : undefined} onLoaded={setHasConversations} />
        ) : null}
        {tab === "notifications" && state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {tab === "notifications" && state.status === "error" ? <FormError message={state.message} /> : null}
        {tab === "notifications" && state.status === "loaded" ? (
          <>
            <Text accessibilityRole="header" style={styles.section}>
              Offers received
            </Text>
            {offersReceived.length === 0 ? (
              <ExampleNotifications examples={EXAMPLE_OFFERS_RECEIVED} note="Offers on your pieces, and counter offers on yours, will appear here." />
            ) : (
              offersReceived.map((notification) => <NotificationRow key={notification.id} notification={notification} now={now} userId={userId} />)
            )}
            <Text accessibilityRole="header" style={[styles.section, styles.sectionLater]}>
              Everything else
            </Text>
            {everythingElse.length === 0 ? (
              <ExampleNotifications examples={EXAMPLE_NOTIFICATIONS} note="Sales, deliveries, price drops and new followers will appear here." />
            ) : (
              everythingElse.map((notification) => <NotificationRow key={notification.id} notification={notification} now={now} userId={userId} />)
            )}
          </>
        ) : null}
      </View>
      {isWide ? (
        <View style={styles.thread}>
          {openId ? <ConversationPanel id={openId} /> : null}
          {!openId && hasConversations ? <Text style={styles.muted}>Choose a conversation to read it here.</Text> : null}
          {!openId && hasConversations === false ? <ExampleThread /> : null}
        </View>
      ) : null}
      </View>
    </ScrollView>
  );
}

/** An offer on one of my pieces, or a seller's counter to my offer: both wait for my answer. */
function isOfferReceived(notification: Notification): boolean {
  return notification.kind === "offer" || notification.kind === "offer_countered";
}

function NotificationRow({ notification, now, userId }: { notification: Notification; now: Date; userId: string | undefined }) {
  const { order, offer, listing, kind } = notification;
  let content: { message: string; link: Href | null; photo: string | null | undefined } | null = null;
  const { actor } = notification;
  if (isSocialKind(kind)) {
    content = actor
      ? { message: socialMessage(kind, actor.display_name), link: notification.post_id ? `/post/${notification.post_id}` : `/profile/${actor.username}`, photo: null }
      : null;
  } else if (isModerationKind(kind)) {
    content = {
      message: moderationMessage(kind, listing?.title, notification.note),
      link: kind.startsWith("brand_verification")
        ? "/brand-verification"
        : kind === "trader_status_check"
          ? "/seller-kind?confirm=1"
        : kind === "post_published" && notification.post_id
          ? `/post/${notification.post_id}`
        : listing && (kind.startsWith("listing_") || kind === "brand_banned")
          ? `/edit-listing/${listing.id}`
          : null,
      photo: listing?.front_photo_path,
    };
  } else if (kind === "occasion_match") {
    content = listing ? { message: occasionMatchMessage(listing.title, notification.note), link: `/listing/${listing.id}`, photo: listing.front_photo_path } : null;
  } else if (kind === "price_drop") {
    content = listing
      ? { message: priceDropMessage(listing.title, notification.price_pence), link: `/listing/${listing.id}`, photo: listing.front_photo_path }
      : null;
  } else if (isTaxKind(kind)) {
    content = { message: taxMessage(kind), link: "/tax-details", photo: null };
  } else if (offer && isOfferKind(kind)) {
    content = { message: offerMessage(kind, offer, offer.seller_id === userId), link: `/offer/${offer.id}`, photo: offer.listing?.front_photo_path };
  } else if (order && !isOfferKind(kind) && !isTaxKind(kind)) {
    content = {
      message: notificationMessage(kind, order),
      link: notificationLink(order.id, order.seller_id === userId, kind),
      photo: order.order_items[0]?.listing?.front_photo_path,
    };
  }
  if (!content) {
    return null;
  }
  const { message, link, photo } = content;
  const row = (
    <>
      {actor && isSocialKind(kind) ? (
        <Avatar path={actor.avatar_path} name={actor.display_name} size={44} />
      ) : (
        <View style={styles.thumb}>{photo ? <Image source={photoUrl(photo)} style={styles.photo} contentFit="cover" /> : null}</View>
      )}
      <Text style={styles.message}>{message}</Text>
      <Text style={styles.time}>{timeAgo(notification.created_at, now)}</Text>
    </>
  );
  return link ? (
    <Pressable accessibilityRole="link" onPress={() => router.push(link)} style={styles.row}>
      {row}
    </Pressable>
  ) : (
    <View style={styles.row}>{row}</View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    alignSelf: "flex-start",
    gap: 2,
    padding: 3,
    marginBottom: 24,
    borderRadius: 999,
    backgroundColor: colors.selected,
  },
  tab: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  tabChosen: {
    backgroundColor: colors.surface,
  },
  tabLabel: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  page: {
    width: "100%",
  },
  pageWide: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
    ...widePage,
  },
  content: {
    gap: 2,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 48,
  },
  contentWide: {
    width: 380,
    alignSelf: "flex-start",
    paddingHorizontal: 0,
  },
  thread: {
    flex: 1,
    minHeight: 560,
    gap: 14,
    marginTop: 28,
    padding: 24,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  title: {
    marginBottom: 20,
    fontFamily: fonts.body,
    fontSize: 44,
    lineHeight: 50,
    textTransform: "uppercase",
    color: colors.ink,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 14,
  },
  thumb: {
    width: 44,
    height: 56,
    overflow: "hidden",
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  message: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  time: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.muted,
  },
  section: { ...italicRoom, marginBottom: 4, fontFamily: fonts.serifItalic, fontSize: 28, lineHeight: 31, color: colors.ink },
  sectionLater: { marginTop: 22 },
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
});
