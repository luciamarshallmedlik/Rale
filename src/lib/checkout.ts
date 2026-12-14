import { FunctionsHttpError } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import type { Database } from "@/lib/database.types";
import { DELIVERY_SPEEDS, type DeliverySpeed, type Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type DeliveryAddress = { name: string; address: string; town: string; postcode: string };

/** What the server worked out for this checkout, shown on the Review step before paying. */
export type CheckoutStarted = {
  orderId: string;
  /** Stripe's payment page. Null for same day and next day, which are requests the seller accepts first. */
  checkoutUrl: string | null;
  isRequest: boolean;
  itemsPence: number;
  postagePence: number;
  feePence: number;
  totalPence: number;
  arrivesOn: string;
};

export type CheckoutProblem = { message: string; unavailable: string[] };

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];

export type Order = Pick<
  OrderRow,
  | "id"
  | "order_number"
  | "status"
  | "delivery_speed"
  | "items_pence"
  | "postage_pence"
  | "fee_pence"
  | "total_pence"
  | "arrives_on"
  | "unavailable_titles"
  | "confirm_by"
  | "pay_by"
  | "from_business"
> & {
  order_items: Pick<OrderItemRow, "listing_id" | "title" | "price_pence">[];
  shipment: Pick<Database["public"]["Tables"]["shipments"]["Row"], "method" | "tracking" | "delivered_at"> | null;
  dispute: Pick<Database["public"]["Tables"]["disputes"]["Row"], "status"> | null;
  change_of_mind_return: Pick<Database["public"]["Tables"]["change_of_mind_returns"]["Row"], "status"> | null;
};

const ORDER_COLUMNS =
  "id, order_number, status, delivery_speed, items_pence, postage_pence, fee_pence, total_pence, arrives_on, unavailable_titles, confirm_by, pay_by, order_items (listing_id, title, price_pence), from_business, shipment:shipments (method, tracking, delivered_at), dispute:disputes (status), change_of_mind_return:change_of_mind_returns (status)";
const START_ERROR = "Checkout isn't working right now. Check your connection and try again.";

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function readStarted(data: unknown): CheckoutStarted | null {
  const orderId = field(data, "order_id");
  const checkoutUrl = field(data, "checkout_url");
  const isRequest = field(data, "is_request");
  const arrivesOn = field(data, "arrives_on");
  const amounts = ["items_pence", "postage_pence", "fee_pence", "total_pence"].map((key) => field(data, key));
  if (
    typeof orderId !== "string" ||
    typeof isRequest !== "boolean" ||
    (isRequest ? checkoutUrl !== null : typeof checkoutUrl !== "string") ||
    typeof arrivesOn !== "string"
  ) {
    return null;
  }
  const [itemsPence, postagePence, feePence, totalPence] = amounts;
  if (
    typeof itemsPence !== "number" ||
    typeof postagePence !== "number" ||
    typeof feePence !== "number" ||
    typeof totalPence !== "number"
  ) {
    return null;
  }
  return { orderId, checkoutUrl: typeof checkoutUrl === "string" ? checkoutUrl : null, isRequest, itemsPence, postagePence, feePence, totalPence, arrivesOn };
}

async function readProblem(error: unknown): Promise<CheckoutProblem> {
  if (!(error instanceof FunctionsHttpError)) {
    return { message: START_ERROR, unavailable: [] };
  }
  const body: unknown = await error.context.json().catch(() => null);
  const message = field(body, "error");
  const unavailable = field(body, "unavailable");
  return {
    message: typeof message === "string" ? message : START_ERROR,
    unavailable: Array.isArray(unavailable) ? unavailable.filter((title) => typeof title === "string") : [],
  };
}

/** Asks the server to price the checkout and open a Stripe payment page. The app never sends a price. */
export async function startCheckout(input: {
  listingIds: string[];
  deliverySpeed: DeliverySpeed;
  address: DeliveryAddress;
  returnUrl: string;
}): Promise<{ ok: true; value: CheckoutStarted } | { ok: false; problem: CheckoutProblem }> {
  const { data, error } = await supabase.functions.invoke("create-checkout", {
    body: {
      listing_ids: input.listingIds,
      delivery_speed: input.deliverySpeed,
      address: input.address,
      return_url: input.returnUrl,
    },
  });
  if (error) {
    console.error("Starting checkout failed", error);
    return { ok: false, problem: await readProblem(error) };
  }
  const started = readStarted(data);
  if (!started) {
    console.error("Checkout answer wasn't understood", data);
    return { ok: false, problem: { message: START_ERROR, unavailable: [] } };
  }
  return { ok: true, value: started };
}

/** The address from my last checkout, to fill in the form. */
export async function getLastAddress(userId: string): Promise<DeliveryAddress | null> {
  const { data, error } = await supabase
    .from("orders")
    .select("delivery_name, delivery_address, delivery_town, delivery_postcode")
    .eq("buyer_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("Loading last address failed", error);
    return null;
  }
  return data
    ? { name: data.delivery_name, address: data.delivery_address, town: data.delivery_town, postcode: data.delivery_postcode }
    : null;
}

export async function getOrder(orderId: string): Promise<Result<Order | null>> {
  const { data, error } = await supabase.from("orders").select(ORDER_COLUMNS).eq("id", orderId).maybeSingle();
  if (error) {
    console.error("Loading order failed", error);
    return { ok: false, message: "We couldn't load your order. Check your connection and try again." };
  }
  return { ok: true, value: data };
}

/** "2026-12-10" → "Thursday 10 December". */
export function formatArrival(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** The speeds every piece in this checkout offers, fastest first. Same day only before 2pm; it also needs a London address, which the server checks. */
export function sharedSpeeds(items: { delivery_speeds: DeliverySpeed[] }[], now: Date): DeliverySpeed[] {
  return DELIVERY_SPEEDS.map(({ speed }) => speed).filter(
    (speed) => items.every((item) => item.delivery_speeds.includes(speed)) && (speed !== "same_day" || sameDayOpen(now)),
  );
}

/** Same day can be ordered until 2pm London time. The server checks this too; this just hides the option. */
export function sameDayOpen(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 14;
}

async function requestProblem(error: unknown, what: string): Promise<{ ok: false; message: string }> {
  console.error(`${what} failed`, error);
  return { ok: false, message: (await readProblem(error)).message };
}

/** Sends the seller a same day or next day request for an order the buyer has just reviewed. */
export async function sendRequest(orderId: string): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("delivery-request", { body: { action: "send", order_id: orderId } });
  if (error || field(data, "sent") !== true) {
    return requestProblem(error ?? data, "Sending request");
  }
  return { ok: true, value: null };
}

/** Stripe's payment page for a request the seller has accepted. */
export async function payForRequest(orderId: string): Promise<Result<string>> {
  const returnUrl = Linking.createURL("/");
  const { data, error } = await supabase.functions.invoke("delivery-request", {
    body: { action: "pay", order_id: orderId, return_url: returnUrl.endsWith("/") ? returnUrl : `${returnUrl}/` },
  });
  const url = field(data, "checkout_url");
  if (error || typeof url !== "string") {
    return requestProblem(error ?? data, "Opening payment for a request");
  }
  return { ok: true, value: url };
}

/** Opens Stripe's payment page. On web the page takes over; on phones it opens in a browser sheet. */
export async function openPaymentPage(url: string, orderId: string): Promise<void> {
  if (Platform.OS === "web") {
    window.location.assign(url);
    return;
  }
  const result = await WebBrowser.openAuthSessionAsync(url, Linking.createURL("/"));
  if (result.type === "success") {
    router.replace(`/order/${orderId}?paying=1`);
  }
}
