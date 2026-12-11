import { FunctionsHttpError } from "@supabase/supabase-js";

import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

export type CollectionChoices = { slots: string[]; hasCollectionAddress: boolean };

const ARRANGE_ERROR = "Booking isn't working right now. Check your connection and try again.";

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

/** The server's own message, such as a passed deadline, or a general one. */
async function problem(error: unknown, data: unknown, what: string): Promise<{ ok: false; message: string }> {
  console.error(`${what} failed`, error ?? data);
  if (!(error instanceof FunctionsHttpError)) {
    return { ok: false, message: ARRANGE_ERROR };
  }
  const message = field(await error.context.json().catch(() => null), "error");
  return { ok: false, message: typeof message === "string" ? message : ARRANGE_ERROR };
}

/** The 2-hour collection windows the seller can choose for this sale, as the start of each. */
export async function getCollectionChoices(orderId: string): Promise<Result<CollectionChoices>> {
  const { data, error } = await supabase.functions.invoke("arrange-delivery", { body: { order_id: orderId, action: "slots" } });
  const slots = field(data, "slots");
  const hasAddress = field(data, "has_collection_address");
  if (error || !Array.isArray(slots) || typeof hasAddress !== "boolean") {
    return problem(error, data, "Loading collection times");
  }
  return { ok: true, value: { slots: slots.filter((slot) => typeof slot === "string"), hasCollectionAddress: hasAddress } };
}

/** Books a courier to collect in the window starting at `startsAt`, or (with null) chooses drop off. */
export async function arrangeDelivery(orderId: string, startsAt: string | null): Promise<Result<null>> {
  const body = startsAt ? { order_id: orderId, action: "collection", starts_at: startsAt } : { order_id: orderId, action: "drop_off" };
  const { data, error } = await supabase.functions.invoke("arrange-delivery", { body });
  if (error || field(data, "arranged") !== true) {
    return problem(error, data, "Arranging delivery");
  }
  return { ok: true, value: null };
}

/** Turns down a same day or next day request. The buyer can check out with standard instead. */
export async function declineRequest(orderId: string): Promise<Result<null>> {
  const { data, error } = await supabase.functions.invoke("arrange-delivery", { body: { order_id: orderId, action: "decline" } });
  if (error || field(data, "declined") !== true) {
    return problem(error, data, "Declining request");
  }
  return { ok: true, value: null };
}

/** "Friday 11 December", in London time. */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
}

/** "2pm to 4pm", for the 2-hour window starting at `iso`, in London time. */
export function formatWindow(iso: string): string {
  const start = new Date(iso);
  const end = new Date(start.getTime() + 2 * 3600000);
  return `${formatHour(start)} to ${formatHour(end)}`;
}

function formatHour(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hour12: true }).formatToParts(at);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "";
  const period = parts.find((part) => part.type === "dayPeriod")?.value.toLowerCase() ?? "";
  return `${hour}${period}`;
}
