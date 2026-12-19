import { type Href, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import type { Database } from "@/lib/database.types";
import { deliveryLabel, formatPrice, type Result } from "@/lib/listings";
import { getUnreadMessageCount } from "@/lib/messages";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type ShipmentRow = Database["public"]["Tables"]["shipments"]["Row"];

type SoldPiece = Pick<OrderItemRow, "title" | "price_pence"> & { listing: { front_photo_path: string | null } | null };

type OfferRow = Database["public"]["Tables"]["offers"]["Row"];

export type Notification = Pick<NotificationRow, "id" | "kind" | "created_at" | "read_at" | "price_pence" | "note"> & {
  listing: { id: string; title: string; front_photo_path: string | null } | null;
  post_id: string | null;
  actor: { username: string; display_name: string; avatar_path: string | null } | null;
  offer: (Pick<OfferRow, "id" | "seller_id" | "amount_pence" | "counter_pence"> & { listing: { title: string; front_photo_path: string | null } | null }) | null;
  order: (Pick<OrderRow, "id" | "seller_id" | "items_pence" | "confirm_by" | "pay_by" | "delivery_speed"> & { order_items: SoldPiece[] }) | null;
};

export type Sale = Pick<
  OrderRow,
  "id" | "order_number" | "status" | "items_pence" | "delivery_speed" | "delivery_town" | "delivery_postcode" | "arrives_on" | "confirm_by" | "pay_by"
> & {
  order_items: Pick<OrderItemRow, "listing_id" | "title" | "price_pence">[];
  shipment: Pick<ShipmentRow, "method" | "collection_starts_at" | "drop_off_by" | "courier_reference" | "tracking" | "label_url"> | null;
  dispute: Pick<Database["public"]["Tables"]["disputes"]["Row"], "status"> | null;
  change_of_mind_return: Pick<Database["public"]["Tables"]["change_of_mind_returns"]["Row"], "status"> | null;
};

const LOAD_ERROR = "We couldn't load your inbox. Check your connection and try again.";

export async function getNotifications(): Promise<Result<Notification[]>> {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, kind, created_at, read_at, price_pence, note, post_id, listing:listings (id, title, front_photo_path), actor:profiles!notifications_actor_id_fkey (username, display_name, avatar_path), order:orders (id, seller_id, items_pence, confirm_by, pay_by, delivery_speed, order_items (title, price_pence, listing:listings (front_photo_path))), offer:offers (id, seller_id, amount_pence, counter_pence, listing:listings (title, front_photo_path))",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Loading notifications failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data };
}

/** Marks everything in my inbox as read. Failing only means the count stays, so it's logged, not shown. */
export async function markNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) {
    console.error("Marking notifications read failed", error);
  }
}

async function getUnreadCount(): Promise<number | null> {
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) {
    console.error("Counting notifications failed", error);
    return null;
  }
  return count;
}

/** How many notifications and messages I haven't seen, refreshed whenever the screen comes into view. */
export function useUnreadCount(): number | null {
  const userId = useSession().session?.user.id;
  const [count, setCount] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) {
        return;
      }
      let current = true;
      Promise.all([getUnreadCount(), getUnreadMessageCount(userId)]).then(([notifications, messages]) => {
        if (current) {
          setCount(notifications === null && messages === null ? null : (notifications ?? 0) + (messages ?? 0));
        }
      });
      return () => {
        current = false;
      };
    }, [userId]),
  );

  return count;
}

export async function getSale(orderId: string): Promise<Result<Sale | null>> {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, items_pence, delivery_speed, delivery_town, delivery_postcode, arrives_on, confirm_by, pay_by, order_items (listing_id, title, price_pence), shipment:shipments (method, collection_starts_at, drop_off_by, courier_reference, tracking, label_url), dispute:disputes (status), change_of_mind_return:change_of_mind_returns (status)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Loading sale failed", error);
    return { ok: false, message: "We couldn't load this sale. Check your connection and try again." };
  }
  return { ok: true, value: data };
}

type NotifiedOrder = NonNullable<Notification["order"]>;

function pieces(order: NotifiedOrder): string {
  const [first, ...rest] = order.order_items;
  const more = rest.length === 0 ? "" : ` and ${rest.length} more ${rest.length === 1 ? "piece" : "pieces"}`;
  return `${first?.title ?? "a piece"}${more}`;
}

/** "You sold Pink taffeta shorts and 1 more piece for £30. Confirm by 3:45pm on Friday 11 December." */
export function saleMessage(order: NotifiedOrder): string {
  const deadline = order.confirm_by ? ` Confirm by ${formatDeadline(order.confirm_by)}.` : "";
  return `You sold ${pieces(order)} for ${formatPrice(order.items_pence)}.${deadline}`;
}

const OFFER_KINDS = ["offer", "offer_countered", "offer_accepted", "offer_declined"] as const;
type OfferKind = (typeof OFFER_KINDS)[number];
type NotifiedOffer = NonNullable<Notification["offer"]>;

const TAX_KINDS = ["tax_details_needed", "tax_payouts_held"] as const;
type TaxKind = (typeof TAX_KINDS)[number];

export function isTaxKind(kind: Notification["kind"]): kind is TaxKind {
  return (TAX_KINDS as readonly string[]).includes(kind);
}

const SOCIAL_KINDS = ["new_follower", "followed_post", "post_liked", "post_commented", "comment_replied"] as const;
type SocialKind = (typeof SOCIAL_KINDS)[number];

export function isSocialKind(kind: Notification["kind"]): kind is SocialKind {
  return (SOCIAL_KINDS as readonly string[]).includes(kind);
}

/** M2: what someone did, in the inbox. */
export function socialMessage(kind: SocialKind, actorName: string): string {
  switch (kind) {
    case "new_follower":
      return `${actorName} started following you.`;
    case "followed_post":
      return `${actorName} posted something new.`;
    case "post_liked":
      return `${actorName} liked your post.`;
    case "post_commented":
      return `${actorName} commented on your post.`;
    case "comment_replied":
      return `${actorName} replied to your comment.`;
  }
}

const MODERATION_KINDS = [
  "report_decided",
  "listing_removed",
  "listing_restored",
  "account_warning",
  "account_suspended",
  "account_restored",
  "brand_banned",
  "brand_verification_approved",
  "brand_verification_rejected",
  "trader_status_check",
  "seller_kind_changed",
  "post_published",
  "post_removed",
] as const;
type ModerationKind = (typeof MODERATION_KINDS)[number];

export function isModerationKind(kind: Notification["kind"]): kind is ModerationKind {
  return (MODERATION_KINDS as readonly string[]).includes(kind);
}

/** T1 and T2: what a moderation decision says in the inbox, with the team's reason. */
export function moderationMessage(kind: ModerationKind, listingTitle: string | undefined, note: string | null): string {
  const reason = note ? ` Reason: ${note}` : "";
  const piece = listingTitle ?? "Your listing";
  switch (kind) {
    case "report_decided":
      return "Thanks for your report. The RALE team looked at it and made a decision.";
    case "listing_removed":
      return `${piece} was removed by RALE.${reason}`;
    case "listing_restored":
      return `${piece} is back on RALE.${reason}`;
    case "account_warning":
      return `A warning from the RALE team.${reason}`;
    case "account_suspended":
      return `Your account is suspended, so your listings are hidden and you can't list new pieces.${reason}`;
    case "account_restored":
      return `Your account is no longer suspended.${reason}`;
    case "brand_verification_approved":
      return `Your account is now a verified brand.${reason}`;
    case "brand_verification_rejected":
      return `Your brand verification wasn't approved.${reason}`;
    case "trader_status_check":
      return `RALE asks you to confirm whether you sell as an individual or a business.${reason}`;
    case "seller_kind_changed":
      return `RALE changed your account to a business seller.${reason}`;
    case "post_published":
      return `Your post is live.${reason}`;
    case "post_removed":
      return `Your post was removed by RALE.${reason}`;
    case "brand_banned":
      return `${piece} is hidden because RALE no longer allows its brand.${reason}`;
  }
}

/** D6: a piece I saved got cheaper. */
export function priceDropMessage(title: string, pricePence: number | null): string {
  return pricePence === null ? `${title}, which you saved, is cheaper now.` : `${title}, which you saved, is now ${formatPrice(pricePence)}.`;
}

/** N1: a new piece matches one of my occasions. The notification keeps the occasion's name as it was. */
export function occasionMatchMessage(title: string, occasion: string | null): string {
  return occasion ? `A new piece for ${occasion}: ${title}.` : `A new piece for one of your occasions: ${title}.`;
}

/** N1: the notifications I can switch off in Settings. Orders, payments, disputes and RALE's decisions always arrive. */
export const MUTABLE_NOTIFICATIONS = [
  { kind: "new_follower", label: "New followers" },
  { kind: "followed_post", label: "New posts from people I follow" },
  { kind: "post_liked", label: "Likes on my posts" },
  { kind: "post_commented", label: "Comments on my posts" },
  { kind: "comment_replied", label: "Replies to my comments" },
  { kind: "occasion_match", label: "New pieces for my occasions" },
] as const;
export type MutableKind = (typeof MUTABLE_NOTIFICATIONS)[number]["kind"];

export async function getMutedKinds(): Promise<Result<Set<string>>> {
  const { data, error } = await supabase.from("notification_mutes").select("kind");
  if (error) {
    console.error("Loading notification settings failed", error);
    return { ok: false, message: "We couldn't load your notification settings. Try again." };
  }
  return { ok: true, value: new Set(data.map((row) => row.kind)) };
}

export async function setMuted(kind: MutableKind, muted: boolean): Promise<Result<null>> {
  const { error } = muted
    ? await supabase.from("notification_mutes").insert({ kind })
    : await supabase.from("notification_mutes").delete().eq("kind", kind);
  // Muting twice (two taps, two devices) already leaves it muted.
  if (error && error.code !== "23505") {
    console.error("Changing notification settings failed", error);
    return { ok: false, message: "We couldn't save that. Check your connection and try again." };
  }
  return { ok: true, value: null };
}

/** What a tax notification (T6) says in the inbox. */
export function taxMessage(kind: TaxKind): string {
  return kind === "tax_payouts_held"
    ? "Your payouts are on hold until you add your tax details."
    : "You've reached HMRC's reporting threshold this year. Add your tax details so we can report your sales.";
}

export function isOfferKind(kind: Notification["kind"]): kind is OfferKind {
  return OFFER_KINDS.some((offerKind) => offerKind === kind);
}

/** What an offer notification says, for the buyer or the seller. */
export function offerMessage(kind: OfferKind, offer: NotifiedOffer, isSeller: boolean): string {
  const title = offer.listing?.title ?? "a piece";
  const counter = formatPrice(offer.counter_pence ?? offer.amount_pence);
  switch (kind) {
    case "offer":
      return `A buyer offered ${formatPrice(offer.amount_pence)} for ${title}. Accept, counter or decline within 48 hours.`;
    case "offer_countered":
      return `The seller countered your offer for ${title} with ${counter}.`;
    case "offer_accepted":
      return isSeller
        ? `The buyer accepted your counter of ${counter} for ${title}.`
        : `Your offer of ${counter} for ${title} was accepted. It's held for you for 24 hours.`;
    case "offer_declined":
      return isSeller ? `The buyer declined your counter of ${counter} for ${title}.` : `Your offer for ${title} was declined.`;
  }
}

/** What an order notification says in the inbox. */
export function notificationMessage(kind: Exclude<Notification["kind"], OfferKind | TaxKind | ModerationKind | SocialKind | "price_drop" | "occasion_match">, order: NotifiedOrder): string {
  const speed = order.delivery_speed === "same_day" ? "same day" : "next day";
  switch (kind) {
    case "sale":
      return saleMessage(order);
    case "request":
      return `A buyer asked for ${speed} delivery of ${pieces(order)} for ${formatPrice(order.items_pence)}.${
        order.confirm_by ? ` Answer by ${formatDeadline(order.confirm_by)}.` : ""
      }`;
    case "request_accepted":
      return `Your ${speed} request for ${pieces(order)} was accepted.${order.pay_by ? ` Pay by ${formatDeadline(order.pay_by)}.` : ""}`;
    case "request_declined":
      return `Your ${speed} request for ${pieces(order)} was declined. You can check out with standard delivery instead.`;
    case "request_lapsed":
      return `The seller didn't answer your ${speed} request for ${pieces(order)} in time. You can check out with standard delivery instead.`;
    case "collected":
      return `Your parcel with ${pieces(order)} was collected by the courier.`;
    case "out_for_delivery":
      return `Your parcel with ${pieces(order)} is out for delivery.`;
    case "delivered":
      return `Your parcel with ${pieces(order)} was delivered.`;
    case "delivery_failed":
      return `Delivery of your parcel with ${pieces(order)} didn't go through. We're looking into it.`;
    case "payout_sent":
      return `Your payout of ${formatPrice(order.items_pence)} for ${pieces(order)} is on its way to your bank.`;
    case "order_cancelled":
      return `Your order of ${pieces(order)} was cancelled because the seller didn't confirm it in time. You've been refunded in full.`;
    case "dispute_opened":
      return `The buyer reported a problem with ${pieces(order)}. Answer within 2 days. Your payout is held until it's sorted.`;
    case "dispute_answered":
      return `The seller answered the problem you reported with ${pieces(order)}.`;
    case "dispute_return_due":
      return `${pieces(order)} is going back to the seller, and the buyer gets the price and postage back.`;
    case "dispute_refunded":
      return `The problem with ${pieces(order)} was settled with a partial refund.`;
    case "dispute_escalated":
      return `The problem with ${pieces(order)} was passed to RALE. We'll decide within 3 working days.`;
    case "return_booked":
      return `The buyer booked the courier to return ${pieces(order)} to you.`;
    case "return_not_booked":
      return `The return of ${pieces(order)} wasn't booked within 10 days, so the dispute closed.`;
    case "return_refunded":
      return `${pieces(order)} is back with the seller, and the buyer got the price and postage back.`;
    case "change_of_mind_return":
      return `The buyer is returning ${pieces(order)} for a change of mind. They're refunded once it's back with you.`;
    case "change_of_mind_refunded":
      return `The change of mind return of ${pieces(order)} is back with the seller, and the buyer was refunded.`;
    case "dispute_decided":
      return `RALE decided the problem with ${pieces(order)}.`;
    case "dispute_withdrawn":
      return `The buyer closed the problem they reported with ${pieces(order)}. Your payout is no longer held.`;
  }
}

/** Where tapping a notification goes: a return or dispute update to it, otherwise the seller to their sale
 * and the buyer to their order. A booked return goes to the sale, which links to either kind of return. */
export function notificationLink(orderId: string, isSeller: boolean, kind?: Notification["kind"]): Href {
  if (kind?.startsWith("change_of_mind_")) {
    return `/return/${orderId}`;
  }
  if (kind?.startsWith("dispute_") || kind === "return_refunded" || kind === "return_not_booked") {
    return `/dispute/${orderId}`;
  }
  return isSeller ? `/sale/${orderId}` : `/order/${orderId}`;
}

/** "3:45pm on Friday 11 December", in London time. */
export function formatDeadline(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const minutes = part("minute") === "00" ? "" : `:${part("minute")}`;
  return `${part("hour")}${minutes}${part("dayPeriod").toLowerCase()} on ${part("weekday")} ${part("day")} ${part("month")}`;
}

/** "now", "5m", "3h", "2d": how long ago, as the prototype's inbox shows it. */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) {
    return "now";
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  if (minutes < 60 * 24) {
    return `${Math.floor(minutes / 60)}h`;
  }
  return `${Math.floor(minutes / (60 * 24))}d`;
}

export function saleDelivery(sale: Sale): string {
  return `${deliveryLabel(sale.delivery_speed)} to ${sale.delivery_town}, ${sale.delivery_postcode}`;
}
