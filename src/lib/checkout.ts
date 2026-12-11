import { FunctionsHttpError } from "@supabase/supabase-js";

import type { Database } from "@/lib/database.types";
import type { DeliverySpeed, Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type DeliveryAddress = { name: string; address: string; town: string; postcode: string };

/** What the server worked out for this checkout, shown on the Review step before paying. */
export type CheckoutStarted = {
  orderId: string;
  checkoutUrl: string;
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
  "id" | "order_number" | "status" | "items_pence" | "postage_pence" | "fee_pence" | "total_pence" | "arrives_on" | "unavailable_titles"
> & { order_items: Pick<OrderItemRow, "listing_id" | "title" | "price_pence">[] };

const ORDER_COLUMNS =
  "id, order_number, status, items_pence, postage_pence, fee_pence, total_pence, arrives_on, unavailable_titles, order_items (listing_id, title, price_pence)";
const START_ERROR = "Checkout isn't working right now. Check your connection and try again.";

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function readStarted(data: unknown): CheckoutStarted | null {
  const orderId = field(data, "order_id");
  const checkoutUrl = field(data, "checkout_url");
  const arrivesOn = field(data, "arrives_on");
  const amounts = ["items_pence", "postage_pence", "fee_pence", "total_pence"].map((key) => field(data, key));
  if (typeof orderId !== "string" || typeof checkoutUrl !== "string" || typeof arrivesOn !== "string") {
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
  return { orderId, checkoutUrl, itemsPence, postagePence, feePence, totalPence, arrivesOn };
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

/** Same day can be ordered until 2pm London time. The server checks this too; this just hides the option. */
export function sameDayOpen(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 14;
}
