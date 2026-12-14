// O2: the rules for when a parcel can be collected or dropped off, and when it then arrives.
// Kept free of Deno and Supabase so the app's tests can check it.
// Every number here is a placeholder until CitySprint confirms its windows (see SPEC.md).

export type DeliverySpeed = "same_day" | "next_day" | "standard";

export type ArrangeRequest =
  | { orderId: string; action: "slots" | "drop_off" | "decline" }
  | { orderId: string; action: "collection"; startsAt: string };

const FIRST_START_HOUR = 8;
const LAST_START_HOUR = 18;
const WINDOW_HOURS = 2;
const SAME_DAY_LAST_START_HOUR = 16;
const NOTICE_MINUTES = 60;
const DAYS_TO_CHOOSE: Record<DeliverySpeed, number> = { same_day: 1, next_day: 2, standard: 3 };
const DROP_OFF_DAYS: Record<DeliverySpeed, number> = { same_day: 0, next_day: 1, standard: 1 };
const DELIVERY_DAYS: Record<DeliverySpeed, number> = { same_day: 0, next_day: 1, standard: 3 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

/** The date in London, as YYYY-MM-DD. */
export function londonDate(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(at);
}

function addDays(date: string, days: number): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** The moment it's `hour` o'clock in London on `date`, allowing for summer time. */
function londonHour(date: string, hour: number): Date {
  const guess = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00Z`);
  const shown = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(guess));
  const aheadBy = (shown - hour + 24) % 24;
  return new Date(guess.getTime() - aheadBy * 3600000);
}

/** The 2-hour collection windows a seller can choose from, as the start of each window. */
export function collectionSlots(speed: DeliverySpeed, now: Date): string[] {
  const earliest = now.getTime() + NOTICE_MINUTES * 60000;
  const lastStart = speed === "same_day" ? SAME_DAY_LAST_START_HOUR : LAST_START_HOUR;
  const today = londonDate(now);
  const slots: string[] = [];
  for (let day = 0; day < DAYS_TO_CHOOSE[speed]; day++) {
    for (let hour = FIRST_START_HOUR; hour <= lastStart; hour += WINDOW_HOURS) {
      const start = londonHour(addDays(today, day), hour);
      if (start.getTime() >= earliest) {
        slots.push(start.toISOString());
      }
    }
  }
  return slots;
}

/** The last day a seller can drop the parcel off, as YYYY-MM-DD. */
export function dropOffBy(speed: DeliverySpeed, now: Date): string {
  return addDays(londonDate(now), DROP_OFF_DAYS[speed]);
}

/** When the parcel arrives if it leaves the seller on `sentOn` (YYYY-MM-DD). */
export function arrivalFrom(speed: DeliverySpeed, sentOn: string): string {
  return addDays(sentOn, DELIVERY_DAYS[speed]);
}

/** Checks the app's request: which order, and how the seller wants to send it. */
export function readRequest(body: unknown): ArrangeRequest | { message: string } {
  const orderId = field(body, "order_id");
  if (typeof orderId !== "string" || !UUID.test(orderId)) {
    return { message: "Choose an order." };
  }
  const action = field(body, "action");
  if (action === "slots" || action === "drop_off" || action === "decline") {
    return { orderId, action };
  }
  if (action === "collection") {
    const startsAt = field(body, "starts_at");
    if (typeof startsAt !== "string" || Number.isNaN(Date.parse(startsAt))) {
      return { message: "Choose a collection time." };
    }
    return { orderId, action, startsAt: new Date(startsAt).toISOString() };
  }
  return { message: "action must be slots, collection, drop_off or decline." };
}
