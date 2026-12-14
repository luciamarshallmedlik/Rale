import { composeEmail, type EmailInput, type EmailKind } from "../supabase/functions/send-emails/compose";

const order = {
  order_number: "RALE1042",
  delivery_speed: "standard" as const,
  delivery_name: "Maya Okafor",
  delivery_address: "12 Elm Row",
  delivery_town: "London",
  delivery_postcode: "E8 3AB",
  items_pence: 4500,
  postage_pence: 350,
  fee_pence: 295,
  total_pence: 5145,
  arrives_on: "2026-12-18",
  confirm_by: "2026-12-17T15:45:00Z",
  items: [
    { title: "Silk slip dress", price_pence: 3000 },
    { title: "Wool scarf", price_pence: 1500 },
  ],
};

function email(input: Partial<EmailInput> & { kind: EmailKind }) {
  return composeEmail({ role: "buyer", order, note: null, dispute: null, payout: null, ...input });
}

test("the buyer's receipt lists each piece, postage, the fee, the total, the address and when it arrives", () => {
  const { subject, text } = email({ kind: "receipt" });

  expect(subject).toBe("Your RALE order RALE1042");
  for (const line of [
    "Silk slip dress: £30",
    "Wool scarf: £15",
    "Postage (Standard): £3.50",
    "Buyer protection fee: £2.95",
    "Total paid: £51.45",
    "Maya Okafor, 12 Elm Row, London, E8 3AB",
    "Friday 18 December",
  ]) {
    expect(text).toContain(line);
  }
});

test("the seller hears about a sale with their deadline in London time", () => {
  const { subject, text } = email({ kind: "sale", role: "seller" });

  expect(subject).toBe("You sold Silk slip dress and 1 more piece");
  expect(text).toContain("Book a collection or choose drop off by 3:45pm on Thursday 17 December.");
  expect(text).toContain("You'll be paid £45");
});

test("a dispute decision says what RALE decided and why, to each side", () => {
  const dispute = { decision: "partial_refund", partial_refund_pence: 1200 };
  const buyer = email({ kind: "dispute_decided", note: "The scarf has a small hole.", dispute });
  const seller = email({ kind: "dispute_decided", role: "seller", note: "The scarf has a small hole.", dispute });

  expect(buyer.text).toContain("RALE decided you'll get a partial refund of £12.");
  expect(seller.text).toContain("RALE decided the buyer gets a partial refund of £12.");
  for (const { text } of [buyer, seller]) {
    expect(text).toContain("Reason: The scarf has a small hole.");
  }
});

test("a payout email shows what reaches the bank after anything taken off", () => {
  const { text } = email({ kind: "payout_sent", role: "seller", payout: { amount_pence: 4500, deducted_pence: 350 } });

  expect(text).toContain("£41.50 is on its way to your bank");
  expect(text).toContain("£3.50 was taken off");
});

test("a cancelled order says the buyer was refunded in full", () => {
  expect(email({ kind: "order_cancelled" }).text).toContain("You've been refunded £51.45 in full");
});

test("what people typed can't change the email's layout", () => {
  const { html } = composeEmail({
    kind: "receipt",
    role: "buyer",
    order: { ...order, items: [{ title: "<b>Dress</b>", price_pence: 4500 }] },
    note: null,
    dispute: null,
    payout: null,
  });

  expect(html).toContain("&lt;b&gt;Dress&lt;/b&gt;");
  expect(html).not.toContain("<b>Dress</b>");
});

test("no email has a hyphen in it, whoever it's for", () => {
  const kinds: EmailKind[] = [
    "receipt",
    "sale",
    "request",
    "delivery_failed",
    "order_cancelled",
    "dispute_refunded",
    "return_refunded",
    "change_of_mind_refunded",
    "dispute_decided",
    "payout_sent",
  ];
  for (const kind of kinds) {
    for (const role of ["buyer", "seller"] as const) {
      const { subject, text } = email({
        kind,
        role,
        note: "Reason given",
        dispute: { decision: "full_refund", partial_refund_pence: null },
        payout: { amount_pence: 4500, deducted_pence: 0 },
      });
      expect(`${subject} ${text}`).not.toMatch(/[-‐‑–—]/);
    }
  }
});
