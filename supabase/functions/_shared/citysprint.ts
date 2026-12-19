// What RALE sends to CitySprint and how it reads the answers, from developer.citysprint.co.uk
// (SameDay Standard v2, Next Day v1, Booking Information v2). Kept free of Deno and network calls so the
// app's tests can check it; citysprint-api.ts does the calling.
import type { Stage } from "../courier-updates/update.ts";

export type Person = { name: string; email: string; address: string; town: string; postcode: string };

export type Parcel = {
  orderNumber: string;
  collectionStartsAt: string;
  seller: Person;
  buyer: Person;
  webhookUrl: string;
};

export type Booked = { reference: string; trackingUrl: string | null; labelUrl: string | null; costPence: number | null };

export type TrackingUpdate = { eventId: string; reference: string; stage: Stage; occurredAt: string };

const LINE_LENGTH = 60;
const TOWN_LENGTH = 30;
// CitySprint refuses a collection time in the past, so a window that has started is booked from just ahead.
const BOOKING_LEAD_MINUTES = 5;
const WINDOW_HOURS = 2;
// RALE doesn't weigh parcels. Clothing in one bag is well under this; CitySprint charges by its own scan.
const PARCEL_WEIGHT_KG = 2;
// End of the next working day: CitySprint's slowest, cheapest next day option.
const NEXT_DAY_SERVICE = "UKND";
const REFERENCE = /^[A-Z0-9-]{4,30}$/;
// Stops CitySprint says went wrong without the parcel being handed over or left safe.
const FAILED_STOP_ISSUES = ["NTD"];

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function minutesAfter(at: Date, minutes: number): string {
  return new Date(at.getTime() + minutes * 60000).toISOString();
}

/** £13.70 → 1370. CitySprint sends pounds with pence as decimals. */
export function poundsToPence(pounds: number): number {
  return Math.round(pounds * 100);
}

function pence(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? poundsToPence(value) : null;
}

/** Splits an address over CitySprint's two 60-character lines, between words. */
function addressLines(address: string): { addressLine1: string; addressLine2?: string } {
  const text = address.trim();
  if (text.length <= LINE_LENGTH) {
    return { addressLine1: text };
  }
  const cut = text.lastIndexOf(" ", LINE_LENGTH);
  const at = cut > 0 ? cut : LINE_LENGTH;
  return { addressLine1: text.slice(0, at).trim(), addressLine2: text.slice(at).trim().slice(0, LINE_LENGTH) };
}

function address(person: Person) {
  return { ...addressLines(person.address), town: person.town.trim().slice(0, TOWN_LENGTH), postcode: person.postcode };
}

function contact(person: Person) {
  return { name: person.name, email: person.email };
}

export function sameDayQuote(accountNumber: string, fromPostcode: string, toPostcode: string, collectFrom: Date) {
  return {
    accountNumber,
    collection: { address: { postcode: fromPostcode }, earliestTime: collectFrom.toISOString() },
    delivery: { address: { postcode: toPostcode } },
  };
}

/** The cheapest same day service CitySprint offers for the journey, or null if there's none. */
export function cheapestSameDay(quote: unknown): { serviceCode: string; pence: number } | null {
  let cheapest: { serviceCode: string; pence: number } | null = null;
  for (const vehicle of list(field(quote, "quotes"))) {
    for (const service of list(field(vehicle, "availableServices"))) {
      const serviceCode = field(service, "serviceCode");
      const price = pence(field(field(service, "priceBreakdown"), "totalBookingPrice"));
      if (field(service, "serviceCategory") !== "Same Day" || typeof serviceCode !== "string" || price === null) {
        continue;
      }
      if (!cheapest || price < cheapest.pence) {
        cheapest = { serviceCode, pence: price };
      }
    }
  }
  return cheapest;
}

export function sameDayBooking(accountNumber: string, serviceCode: string, parcel: Parcel, now: Date) {
  const earliest = Math.max(new Date(parcel.collectionStartsAt).getTime(), now.getTime() + BOOKING_LEAD_MINUTES * 60000);
  return {
    accountNumber,
    contact: { name: "RALE" },
    invoiceReferences: { reference1: parcel.orderNumber },
    serviceRequirement: { serviceCode },
    statusWebhook: { url: parcel.webhookUrl },
    collection: { contact: contact(parcel.seller), address: address(parcel.seller), earliestTime: new Date(earliest).toISOString() },
    delivery: { contact: contact(parcel.buyer), address: address(parcel.buyer) },
    parcels: { parcel: [{ reference: parcel.orderNumber, description: "Clothing", count: 1 }] },
  };
}

export function nextDayBooking(accountNumber: string, parcel: Parcel) {
  const startsAt = new Date(parcel.collectionStartsAt);
  return {
    accountNumber,
    contact: { name: "RALE" },
    invoiceReferences: { reference1: parcel.orderNumber },
    serviceRequirement: { serviceOption: NEXT_DAY_SERVICE },
    collection: {
      contact: contact(parcel.seller),
      address: { ...address(parcel.seller), residentialAddress: true },
      earliestTime: startsAt.toISOString(),
      closeTime: minutesAfter(startsAt, WINDOW_HOURS * 60),
    },
    delivery: {
      contact: contact(parcel.buyer),
      address: { ...address(parcel.buyer), residentialAddress: true },
      signatureRequired: false,
    },
    parcels: {
      isDocuments: false,
      attributes: { isHazardous: false, isOversized: false, isStandardShape: true },
      totalParcelCount: 1,
      totalWeightKg: PARCEL_WEIGHT_KG,
      parcel: [],
    },
  };
}

function reference(value: unknown): string | null {
  const text = typeof value === "number" && Number.isInteger(value) ? String(value) : value;
  return typeof text === "string" && REFERENCE.test(text) ? text : null;
}

function url(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://") ? value : null;
}

/** What a successful booking gives back, or null if it isn't one. */
export function readBooking(body: unknown): Booked | null {
  const bookingNumber = reference(field(body, "bookingNumber"));
  if (!bookingNumber) {
    return null;
  }
  return {
    reference: bookingNumber,
    trackingUrl: url(field(body, "trackingURL")),
    labelUrl: url(field(body, "label")),
    costPence: pence(field(field(body, "priceBreakdown"), "totalBookingPrice")),
  };
}

/**
 * CitySprint's status messages aren't signed, so RALE takes only the booking number from one and then
 * asks CitySprint itself what happened (trackingUpdates). Same day sends bookingNumber, next day tracking_number.
 */
export function readStatusWebhook(body: unknown): { reference: string } | { message: string } {
  const found = reference(field(body, "bookingNumber")) ?? reference(field(body, "tracking_number"));
  return found ? { reference: found } : { message: "Send a booking number." };
}

function stageOf(event: unknown, collected: boolean): Stage | null {
  const type = field(event, "type");
  if (type === "COLLECTION FAILED" || type === "BOOKING CANCELLED") {
    return "failed";
  }
  if (type === "COLLECTED") {
    return "collected";
  }
  if (type === "TRACK" && String(field(event, "event")).toUpperCase().includes("OUT FOR DELIVERY")) {
    return collected ? "out_for_delivery" : null;
  }
  if ((type === "STOP COMPLETED" || type === "JOB COMPLETED") && collected) {
    const issue = field(field(event, "stopIssue"), "code");
    return typeof issue === "string" && FAILED_STOP_ISSUES.includes(issue) ? "failed" : "delivered";
  }
  return null;
}

/**
 * Turns CitySprint's tracking history (newest first, as the tracking API sends it) into RALE's stages,
 * oldest first, each at most once. The event id is the stage, so hearing it again changes nothing.
 */
export function trackingUpdates(bookingNumber: string, statusDetails: unknown[]): TrackingUpdate[] {
  const updates: TrackingUpdate[] = [];
  let collected = false;
  for (const event of [...statusDetails].reverse()) {
    const time = field(event, "timeStamp");
    const occurredAt = typeof time === "string" ? new Date(time) : null;
    if (!occurredAt || Number.isNaN(occurredAt.getTime())) {
      continue;
    }
    const stage = stageOf(event, collected);
    if (!stage || updates.some((update) => update.stage === stage)) {
      continue;
    }
    collected ||= stage === "collected";
    updates.push({ eventId: `citysprint-${bookingNumber}-${stage}`, reference: bookingNumber, stage, occurredAt: occurredAt.toISOString() });
  }
  return updates;
}
