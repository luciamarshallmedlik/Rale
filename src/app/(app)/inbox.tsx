import { Image } from "expo-image";
import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton } from "@/components/back-button";
import { FormError } from "@/components/form-error";
import { PageHeader } from "@/components/page-header";
import { colors, fonts } from "@/constants/theme";
import { photoUrl } from "@/lib/listings";
import {
  getNotifications,
  isOfferKind,
  markNotificationsRead,
  type Notification,
  notificationLink,
  notificationMessage,
  offerMessage,
  timeAgo,
} from "@/lib/notifications";
import { useSession } from "@/lib/session";

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "loaded"; notifications: Notification[] };

export default function Inbox() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [state, setState] = useState<LoadState>({ status: "loading" });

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
  return (
    <ScrollView style={styles.screen}>
      <PageHeader />
      <View style={styles.content}>
        <BackButton />
        <Text accessibilityRole="header" style={styles.title}>
          Inbox
        </Text>
        {state.status === "loading" ? <ActivityIndicator color={colors.ink} /> : null}
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "loaded" && state.notifications.length === 0 ? (
          <Text style={styles.muted}>Nothing yet. Sales, requests and order updates show up here.</Text>
        ) : null}
        {state.status === "loaded"
          ? state.notifications.map((notification) =>
              <NotificationRow key={notification.id} notification={notification} now={now} userId={userId} />,
            )
          : null}
      </View>
    </ScrollView>
  );
}

function NotificationRow({ notification, now, userId }: { notification: Notification; now: Date; userId: string | undefined }) {
  const { order, offer, kind } = notification;
  let content: { message: string; link: Href; photo: string | null | undefined } | null = null;
  if (offer && isOfferKind(kind)) {
    content = { message: offerMessage(kind, offer, offer.seller_id === userId), link: `/offer/${offer.id}`, photo: offer.listing?.front_photo_path };
  } else if (order && !isOfferKind(kind)) {
    content = {
      message: notificationMessage(kind, order),
      link: notificationLink(order.id, order.seller_id === userId),
      photo: order.order_items[0]?.listing?.front_photo_path,
    };
  }
  if (!content) {
    return null;
  }
  const { message, link, photo } = content;
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(link)} style={styles.row}>
      <View style={styles.thumb}>{photo ? <Image source={photoUrl(photo)} style={styles.photo} contentFit="cover" /> : null}</View>
      <Text style={styles.message}>{message}</Text>
      <Text style={styles.time}>{timeAgo(notification.created_at, now)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 2,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 48,
  },
  title: {
    marginBottom: 12,
    fontFamily: fonts.body,
    fontSize: 34,
    lineHeight: 40,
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
  muted: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
});
