// C2 and C3: everything about what a checkout costs, worked out on the server from the database.
// Kept free of Deno and Supabase so the app's tests can check it.

export type DeliverySpeed = "same_day" | "next_day" | "standard";

export type Piece = {
  id: string;
  seller_id: string;
  title: string;
  price_pence: number | null;
  delivery_speeds: DeliverySpeed[];
  buyable: boolean;
};

export type DeliveryAddress = { name: string; address: string; town: string; postcode: string };

export type CheckoutRequest = {
  listingIds: string[];
  deliverySpeed: DeliverySpeed;
  address: DeliveryAddress;
  returnUrl: string;
};

export type Priced = {
  sellerId: string;
  /** The chosen pieces, in the order they were asked for. */
  pieces: Piece[];
  itemsPence: number;
  postagePence: number;
  feePence: number;
  totalPence: number;
};

export type Problem = { message: string; unavailable?: string[] };

const SPEEDS: Record<DeliverySpeed, { label: string; days: number }> = {
  same_day: { label: "same day", days: 0 },
  next_day: { label: "next day", days: 1 },
  standard: { label: "standard", days: 3 },
};
const MAX_PIECES = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Where Stripe may send the buyer back to: the web app in development, the installed app, Expo Go.
const RETURN_URL_STARTS = ["http://localhost:8081/", "rale://", "exp://"];

/** The buyer protection fee: 5% of the items total, rounded to the nearest penny (halves round up), plus 70p. */
export function buyerProtectionFee(itemsPence: number): number {
  return Math.floor((itemsPence * 5 + 50) / 100) + 70;
}

/** "e83pn" → "E8 3PN", or null if it isn't a UK postcode. */
export function normalisePostcode(raw: string): string | null {
  const compact = raw.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/.test(compact)) {
    return null;
  }
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

/** Same day can be ordered until 2pm London time, the latest a seller can be asked to confirm it. */
export function sameDayOpen(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 14;
}

/** The arrival date, as YYYY-MM-DD, counting from today in London. */
export function arrivalDate(speed: DeliverySpeed, now: Date): string {
  const london = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
  const date = new Date(`${london}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + SPEEDS[speed].days);
  return date.toISOString().slice(0, 10);
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

function isSpeed(value: unknown): value is DeliverySpeed {
  return typeof value === "string" && Object.hasOwn(SPEEDS, value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

/** Checks the app's request. Never trusts anything in it except which pieces, speed and address were chosen. */
export function readRequest(body: unknown): CheckoutRequest | Problem {
  const ids = field(body, "listing_ids");
  if (
    !Array.isArray(ids) ||
    !ids.every(isUuid) ||
    ids.length === 0 ||
    ids.length > MAX_PIECES ||
    new Set(ids).size !== ids.length
  ) {
    return { message: "Choose the pieces to check out." };
  }
  const speed = field(body, "delivery_speed");
  if (!isSpeed(speed)) {
    return { message: "Choose a delivery speed." };
  }
  const address = field(body, "address");
  const name = text(field(address, "name"), 80);
  const line = text(field(address, "address"), 200);
  const town = text(field(address, "town"), 60);
  if (!name || !line || !town) {
    return { message: "Enter your name, address and town." };
  }
  const rawPostcode = field(address, "postcode");
  const postcode = typeof rawPostcode === "string" ? normalisePostcode(rawPostcode) : null;
  if (!postcode) {
    return { message: "Enter a UK postcode, like E8 3PN." };
  }
  const returnUrl = field(body, "return_url");
  if (typeof returnUrl !== "string" || returnUrl.length > 300 || !RETURN_URL_STARTS.some((start) => returnUrl.startsWith(start))) {
    return { message: "The app sent a return address RALE doesn't recognise." };
  }
  return {
    listingIds: ids,
    deliverySpeed: speed,
    address: { name, address: line, town, postcode },
    returnUrl,
  };
}

export function isProblem(value: object): value is Problem {
  return "message" in value;
}

type PriceInput = {
  buyerId: string;
  request: CheckoutRequest;
  pieces: Piece[];
  postagePence: number;
  addressInLondon: boolean;
  now: Date;
};

/** Every rule a checkout must pass, then its totals. */
export function priceCheckout({ buyerId, request, pieces, postagePence, addressInLondon, now }: PriceInput): Priced | Problem {
  const found = new Map(pieces.map((piece) => [piece.id, piece]));
  const unavailable = request.listingIds
    .map((id) => found.get(id))
    .filter((piece) => !piece || !piece.buyable || piece.price_pence === null)
    .map((piece) => piece?.title ?? "A piece");
  if (unavailable.length > 0) {
    return { message: "Some pieces are no longer available.", unavailable };
  }

  const chosen = request.listingIds.flatMap((id) => found.get(id) ?? []);
  const sellerId = chosen[0].seller_id;
  if (chosen.some((piece) => piece.seller_id !== sellerId)) {
    return { message: "Check out one seller at a time." };
  }
  if (sellerId === buyerId) {
    return { message: "You can't buy your own pieces." };
  }
  const speed = request.deliverySpeed;
  if (chosen.some((piece) => !piece.delivery_speeds.includes(speed))) {
    return { message: `Not every piece can go ${SPEEDS[speed].label}. Choose another delivery speed.` };
  }
  if (speed === "same_day" && !sameDayOpen(now)) {
    return { message: "Same day delivery can be ordered until 2pm. Choose another delivery speed." };
  }
  if (speed === "same_day" && !addressInLondon) {
    return { message: "Same day delivery is only for London addresses. Choose another delivery speed." };
  }

  const itemsPence = chosen.reduce((sum, piece) => sum + (piece.price_pence ?? 0), 0);
  const feePence = buyerProtectionFee(itemsPence);
  return { sellerId, pieces: chosen, itemsPence, postagePence, feePence, totalPence: itemsPence + postagePence + feePence };
}
