// N1: the words of each email. Plain functions, so the wording is tested without sending anything.

export type EmailKind =
  | "receipt"
  | "sale"
  | "request"
  | "delivery_failed"
  | "order_cancelled"
  | "dispute_refunded"
  | "return_refunded"
  | "change_of_mind_refunded"
  | "dispute_decided"
  | "payout_sent";

export type EmailOrder = {
  order_number: string;
  delivery_speed: "same_day" | "next_day" | "standard";
  delivery_name: string;
  delivery_address: string;
  delivery_town: string;
  delivery_postcode: string;
  items_pence: number;
  postage_pence: number;
  fee_pence: number;
  total_pence: number;
  arrives_on: string;
  confirm_by: string | null;
  items: { title: string; price_pence: number }[];
};

export type EmailInput = {
  kind: EmailKind;
  role: "buyer" | "seller";
  order: EmailOrder;
  note: string | null;
  dispute: { decision: string | null; partial_refund_pence: number | null } | null;
  payout: { amount_pence: number; deducted_pence: number } | null;
};

export type Email = { subject: string; text: string; html: string };

const SPEEDS = { same_day: "Same day", next_day: "Next day", standard: "Standard" };
const FOOTER =
  "You're getting this email because of an order on RALE. Emails about orders, payments and disputes can't be switched off.";

function price(pence: number): string {
  const pounds = pence / 100;
  return `£${Number.isInteger(pounds) ? pounds : pounds.toFixed(2)}`;
}

function pieces(order: EmailOrder): string {
  const [first, ...rest] = order.items;
  const more = rest.length === 0 ? "" : ` and ${rest.length} more ${rest.length === 1 ? "piece" : "pieces"}`;
  return `${first?.title ?? "a piece"}${more}`;
}

/** "3:45pm on Thursday 17 December", in London time. */
function deadline(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const minutes = part("minute") === "00" ? "" : `:${part("minute")}`;
  return `${part("hour")}${minutes}${part("dayPeriod").toLowerCase()} on ${part("weekday")} ${part("day")} ${part("month")}`;
}

/** "Friday 18 December" from "2026-12-18". */
function day(isoDate: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${isoDate}T12:00:00Z`),
  );
}

function decisionLine({ role, dispute }: EmailInput): string {
  const who = role === "buyer" ? "you'll get" : "the buyer gets";
  switch (dispute?.decision) {
    case "full_refund":
      return `RALE decided ${who} a full refund of the price and the original postage.`;
    case "partial_refund":
      return `RALE decided ${who} a partial refund of ${price(dispute.partial_refund_pence ?? 0)}.`;
    case "return_required":
      return role === "buyer"
        ? "RALE decided you can return the piece for a refund. Book the return courier in the app within 10 days."
        : "RALE decided the buyer can return the piece for a refund.";
    case "rejected":
      return role === "buyer"
        ? "RALE decided not to uphold the problem, so there's no refund."
        : "RALE decided not to uphold the problem, and your payout will be released.";
    default:
      return "RALE has decided the problem with this order. Open the order in the app to see the decision.";
  }
}

function lines(input: EmailInput): { subject: string; paragraphs: string[] } {
  const { kind, role, order, note, payout, dispute } = input;
  const what = pieces(order);
  const number = `Order ${order.order_number}.`;
  switch (kind) {
    case "receipt":
      return {
        subject: `Your RALE order ${order.order_number}`,
        paragraphs: [
          `Thanks for your order. ${number}`,
          ...order.items.map((item) => `${item.title}: ${price(item.price_pence)}`),
          `Postage (${SPEEDS[order.delivery_speed]}): ${price(order.postage_pence)}`,
          `Buyer protection fee: ${price(order.fee_pence)}`,
          `Total paid: ${price(order.total_pence)}`,
          `Delivering to ${order.delivery_name}, ${order.delivery_address}, ${order.delivery_town}, ${order.delivery_postcode}.`,
          `Estimated arrival: ${day(order.arrives_on)}. You can follow your order in Purchases in the RALE app.`,
        ],
      };
    case "sale":
      return {
        subject: `You sold ${what}`,
        paragraphs: [
          `${number} You sold ${what} for ${price(order.items_pence)}.`,
          order.confirm_by
            ? `Book a collection or choose drop off by ${deadline(order.confirm_by)}. If you don't, the order is cancelled and the buyer is refunded.`
            : "Book a collection or choose drop off in the RALE app.",
          `You'll be paid ${price(order.items_pence)} 2 days after the buyer receives it.`,
        ],
      };
    case "request":
      return {
        subject: `A buyer asked for ${SPEEDS[order.delivery_speed].toLowerCase()} delivery`,
        paragraphs: [
          `${number} A buyer asked for ${SPEEDS[order.delivery_speed].toLowerCase()} delivery of ${what} for ${price(order.items_pence)}.`,
          order.confirm_by
            ? `Accept by booking a collection or choosing drop off, or decline, by ${deadline(order.confirm_by)}.`
            : "Accept or decline it in the RALE app.",
        ],
      };
    case "delivery_failed":
      return {
        subject: `Delivery problem with order ${order.order_number}`,
        paragraphs: [
          `${number} Delivery of the parcel with ${what} didn't go through.`,
          "We're looking into it and will tell you what happens next in the app.",
        ],
      };
    case "order_cancelled":
      return {
        subject: `Order ${order.order_number} was cancelled`,
        paragraphs: [
          `${number} The seller didn't confirm your order of ${what} in time, so it was cancelled.`,
          `You've been refunded ${price(order.total_pence)} in full. Refunds usually reach your account within 5 to 10 working days.`,
        ],
      };
    case "dispute_refunded": {
      const amount = price(dispute?.partial_refund_pence ?? 0);
      return {
        subject: `Partial refund for order ${order.order_number}`,
        paragraphs: [
          role === "buyer"
            ? `${number} The problem with ${what} was settled. You've been refunded ${amount}.`
            : `${number} The problem with ${what} was settled with a partial refund of ${amount} to the buyer.`,
        ],
      };
    }
    case "return_refunded":
    case "change_of_mind_refunded":
      return {
        subject: `Return refunded for order ${order.order_number}`,
        paragraphs: [
          role === "buyer"
            ? `${number} ${what} is back with the seller, and you've been refunded the price and the original postage.`
            : `${number} ${what} is back with you, and the buyer has been refunded the price and the original postage.`,
        ],
      };
    case "dispute_decided":
      return {
        subject: `RALE's decision on order ${order.order_number}`,
        paragraphs: [`${number} ${decisionLine(input)}`, ...(note ? [`Reason: ${note}`] : [])],
      };
    case "payout_sent": {
      const amount = payout?.amount_pence ?? order.items_pence;
      const deducted = payout?.deducted_pence ?? 0;
      return {
        subject: `Your payout for order ${order.order_number}`,
        paragraphs: [
          `${number} ${price(amount - deducted)} is on its way to your bank for ${what}.`,
          ...(deducted > 0 ? [`${price(deducted)} was taken off to cover postage on an earlier return.`] : []),
        ],
      };
    }
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function composeEmail(input: EmailInput): Email {
  const { subject, paragraphs } = lines(input);
  const text = [...paragraphs, "", FOOTER].join("\n");
  const body = paragraphs.map((paragraph) => `<p style="margin:0 0 12px">${escapeHtml(paragraph)}</p>`).join("");
  const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#000;max-width:560px">
<p style="margin:0 0 20px;font-size:20px;letter-spacing:2px">RALE</p>${body}
<p style="margin:24px 0 0;font-size:12px;color:#6B665F">${escapeHtml(FOOTER)}</p></div>`;
  return { subject, text, html };
}
