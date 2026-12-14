// Checks a courier tracking update. Until M4 the format is RALE's stand-in; when the CitySprint API
// arrives, only this file changes.
export type Stage = "collected" | "out_for_delivery" | "delivered" | "failed";
export type CourierUpdate = { eventId: string; reference: string; stage: Stage; occurredAt: string };

const STAGES: readonly string[] = ["collected", "out_for_delivery", "delivered", "failed"];
const REFERENCE = /^[A-Z0-9]{6,20}$/;
// Updates dated further ahead than this are refused: a courier's clock can be a little out, not hours.
const FUTURE_LIMIT_MS = 10 * 60 * 1000;

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function isStage(value: unknown): value is Stage {
  return typeof value === "string" && STAGES.includes(value);
}

export function readUpdate(body: unknown, now: Date): CourierUpdate | { message: string } {
  const eventId = field(body, "event_id");
  const reference = field(body, "reference");
  const stage = field(body, "stage");
  const occurredAt = field(body, "occurred_at");
  if (typeof eventId !== "string" || eventId.length === 0 || eventId.length > 100) {
    return { message: "event_id is required." };
  }
  if (typeof reference !== "string" || !REFERENCE.test(reference)) {
    return { message: "reference must be 6 to 20 capital letters and digits." };
  }
  if (!isStage(stage)) {
    return { message: "stage must be collected, out_for_delivery, delivered or failed." };
  }
  const time = typeof occurredAt === "string" ? new Date(occurredAt) : null;
  if (!time || Number.isNaN(time.getTime()) || time.getTime() > now.getTime() + FUTURE_LIMIT_MS) {
    return { message: "occurred_at must be a time that has happened." };
  }
  return { eventId, reference, stage, occurredAt: time.toISOString() };
}

/** True when `signature` is the hex HMAC-SHA256 of the raw body with the shared secret. */
export async function signedBy(secret: string, body: string, signature: string): Promise<boolean> {
  if (secret.length === 0) {
    return false;
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = signature.match(/^[0-9a-f]{64}$/i)?.[0].match(/../g)?.map((pair) => parseInt(pair, 16));
  if (!bytes) {
    return false;
  }
  return crypto.subtle.verify("HMAC", key, new Uint8Array(bytes), new TextEncoder().encode(body));
}
