// The only code that calls CitySprint. Needs the CITYSPRINT_SUBSCRIPTION_KEY (the same day subscription's key)
// and CITYSPRINT_ACCOUNT_NUMBER secrets; until both are set, same day and next day keep using the stand-in
// courier (see courier-bookings.ts). CITYSPRINT_NEXT_DAY_SUBSCRIPTION_KEY is the Next Day subscription's key,
// if CitySprint gave it a different one.
import {
  type Booked,
  cheapestSameDay,
  nextDayBooking,
  type Parcel,
  readBooking,
  sameDayBooking,
  sameDayQuote,
  type TrackingUpdate,
  trackingUpdates,
} from "./citysprint.ts";

const BASE_URL = "https://apim.citysprint.co.uk";
const TIMEOUT_MS = 15000;

const subscriptionKey = Deno.env.get("CITYSPRINT_SUBSCRIPTION_KEY") ?? "";
const nextDayKey = Deno.env.get("CITYSPRINT_NEXT_DAY_SUBSCRIPTION_KEY") || subscriptionKey;
const accountNumber = Deno.env.get("CITYSPRINT_ACCOUNT_NUMBER") ?? "";

export function citySprintConfigured(): boolean {
  return subscriptionKey !== "" && accountNumber !== "";
}

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string }): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "Ocp-Apim-Subscription-Key": path.startsWith("/nextday/") ? nextDayKey : subscriptionKey,
  };
  if (init.idempotencyKey) {
    headers["Idempotency-Key"] = init.idempotencyKey;
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`CitySprint ${init.method} ${path} answered ${response.status}: ${text.slice(0, 500)}`);
  }
  return text === "" ? null : JSON.parse(text);
}

/** The cheapest same day price for the journey, in pence, or null if CitySprint can't do it. */
export async function quoteSameDay(fromPostcode: string, toPostcode: string, collectFrom: Date): Promise<{ serviceCode: string; pence: number } | null> {
  const quote = await call("/sameday/standard/v2/quotes", { method: "POST", body: sameDayQuote(accountNumber, fromPostcode, toPostcode, collectFrom) });
  return cheapestSameDay(quote);
}

/**
 * Books the courier. Same day is quoted again for the seller's chosen time to get a service code.
 * `idempotencyKey` makes a repeated same day booking return the first one; next day has no such key,
 * so courier-bookings.ts claims the order before calling.
 */
export async function bookWithCitySprint(speed: "same_day" | "next_day", parcel: Parcel, idempotencyKey: string): Promise<Booked> {
  const now = new Date();
  let answer: unknown;
  if (speed === "same_day") {
    const collectFrom = new Date(Math.max(new Date(parcel.collectionStartsAt).getTime(), now.getTime()));
    const service = await quoteSameDay(parcel.seller.postcode, parcel.buyer.postcode, collectFrom);
    if (!service) {
      throw new Error(`CitySprint has no same day service for order ${parcel.orderNumber}`);
    }
    answer = await call("/sameday/standard/v2/bookings?return-price=true", {
      method: "POST",
      body: sameDayBooking(accountNumber, service.serviceCode, parcel, now),
      idempotencyKey,
    });
  } else {
    answer = await call("/nextday/v1/bookings?return-price=true", { method: "POST", body: nextDayBooking(accountNumber, parcel) });
  }
  const booked = readBooking(answer);
  if (!booked) {
    throw new Error(`CitySprint's booking answer for order ${parcel.orderNumber} had no booking number`);
  }
  return booked;
}

/** Where CitySprint says the parcel is, as RALE's stages. */
export async function trackWithCitySprint(reference: string): Promise<TrackingUpdate[]> {
  const answer = await call(`/bookinginfo/v2/tracking/status/${encodeURIComponent(reference)}`, { method: "GET" });
  const details = typeof answer === "object" && answer !== null ? Reflect.get(answer, "statusDetails") : null;
  return trackingUpdates(reference, Array.isArray(details) ? details : []);
}
