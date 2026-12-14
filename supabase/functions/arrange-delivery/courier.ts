// The one place RALE talks to CitySprint. Until M4 it's a stand-in: nothing is booked, and the reference is
// RALE's own. In M4 these two functions call CitySprint's API instead; nothing else needs to change.

export type Booking = { reference: string };

function newReference(): string {
  const digits = crypto.getRandomValues(new Uint32Array(2));
  return `CS${String(digits[0] % 100000000).padStart(8, "0")}${String(digits[1] % 100).padStart(2, "0")}`;
}

/** Books a courier to collect the parcel in the 2 hours starting at `startsAt`. */
export function bookCollection(_details: { orderNumber: string; startsAt: string; postcode: string }): Promise<Booking> {
  return Promise.resolve({ reference: newReference() });
}

/** Tells the courier a parcel will be dropped off, and gets the code the seller shows when they do. */
export function registerDropOff(_details: { orderNumber: string; dropOffBy: string }): Promise<Booking> {
  return Promise.resolve({ reference: newReference() });
}
