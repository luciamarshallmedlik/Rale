import { readUpdate, signedBy } from "../supabase/functions/courier-updates/update";

const NOW = new Date("2026-12-12T10:00:00Z");

async function sign(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

test("a courier update needs an id, a known reference format, a stage and a time that has happened", () => {
  const good = { event_id: "e1", reference: "CS1234567890", stage: "delivered", occurred_at: "2026-12-12T09:58:00Z" };

  expect(readUpdate(good, NOW)).toEqual({ eventId: "e1", reference: "CS1234567890", stage: "delivered", occurredAt: "2026-12-12T09:58:00.000Z" });
  expect(readUpdate({ ...good, event_id: "" }, NOW)).toEqual({ message: "event_id is required." });
  expect(readUpdate({ ...good, reference: "cs12" }, NOW)).toEqual({ message: "reference must be 6 to 20 capital letters and digits." });
  expect(readUpdate({ ...good, stage: "booked" }, NOW)).toEqual({ message: "stage must be collected, out_for_delivery, delivered or failed." });
  expect(readUpdate({ ...good, occurred_at: "2026-12-12T13:00:00Z" }, NOW)).toEqual({ message: "occurred_at must be a time that has happened." });
});

test("only updates signed with the shared secret are accepted", async () => {
  const body = '{"event_id":"e1"}';
  const signature = await sign("shared-secret", body);

  expect(await signedBy("shared-secret", body, signature)).toBe(true);
  expect(await signedBy("shared-secret", '{"event_id":"e2"}', signature)).toBe(false);
  expect(await signedBy("other-secret", body, signature)).toBe(false);
  expect(await signedBy("", body, signature)).toBe(false);
  expect(await signedBy("shared-secret", body, "not-a-signature")).toBe(false);
});
