import {
  cheapestSameDay,
  nextDayBooking,
  poundsToPence,
  readBooking,
  readStatusWebhook,
  sameDayBooking,
  sameDayQuote,
  trackingUpdates,
} from "../supabase/functions/_shared/citysprint";

const NOW = new Date("2026-12-14T09:00:00Z");

const parcel = {
  orderNumber: "RALE20002",
  collectionStartsAt: "2026-12-14T10:00:00.000Z",
  seller: { name: "Ada Lovelace", email: "ada@example.com", address: "Flat 2, 14 Mare Street", town: "London", postcode: "E8 3PN" },
  buyer: { name: "Grace Hopper", email: "grace@example.com", address: "60 City Road", town: "London", postcode: "EC1V 2NX" },
  webhookUrl: "https://project.supabase.co/functions/v1/courier-updates",
};

test("CitySprint's prices in pounds become whole pence", () => {
  expect(poundsToPence(13.7)).toBe(1370);
  expect(poundsToPence(2.2)).toBe(220);
  expect(poundsToPence(22.08)).toBe(2208);
  expect(poundsToPence(0.1 + 0.2)).toBe(30);
});

test("a same day quote asks from the seller's postcode to the buyer's, from when the parcel can be collected", () => {
  expect(sameDayQuote("APIM1", "E8 3PN", "EC1V 2NX", new Date("2026-12-14T10:00:00Z"))).toEqual({
    accountNumber: "APIM1",
    collection: { address: { postcode: "E8 3PN" }, earliestTime: "2026-12-14T10:00:00.000Z" },
    delivery: { address: { postcode: "EC1V 2NX" } },
  });
});

test("the cheapest same day service in a quote is chosen, with its price including VAT", () => {
  const quote = {
    quotes: [
      {
        vehicleType: "V",
        availableServices: [
          { serviceCode: "DV", serviceCategory: "Same Day", priceBreakdown: { totalBookingPrice: 24.7 } },
          { serviceCode: "4V", serviceCategory: "Same Day", priceBreakdown: { totalBookingPrice: 13.7 } },
        ],
      },
      { vehicleType: "T", availableServices: [{ serviceCode: "8T", serviceCategory: "Same Day", priceBreakdown: { totalBookingPrice: 37.7 } }] },
    ],
  };

  expect(cheapestSameDay(quote)).toEqual({ serviceCode: "4V", pence: 1370 });
  expect(cheapestSameDay({ quotes: [{ vehicleType: "X", availableServices: [] }] })).toBeNull();
  expect(cheapestSameDay({ errors: [{ message: "nope" }] })).toBeNull();
});

test("a same day booking collects from the seller in their window and tells RALE's tracking address", () => {
  expect(sameDayBooking("APIM1", "4V", parcel, NOW)).toEqual({
    accountNumber: "APIM1",
    contact: { name: "RALE" },
    invoiceReferences: { reference1: "RALE20002" },
    serviceRequirement: { serviceCode: "4V" },
    statusWebhook: { url: "https://project.supabase.co/functions/v1/courier-updates" },
    collection: {
      contact: { name: "Ada Lovelace", email: "ada@example.com" },
      address: { addressLine1: "Flat 2, 14 Mare Street", town: "London", postcode: "E8 3PN" },
      earliestTime: "2026-12-14T10:00:00.000Z",
    },
    delivery: {
      contact: { name: "Grace Hopper", email: "grace@example.com" },
      address: { addressLine1: "60 City Road", town: "London", postcode: "EC1V 2NX" },
    },
    parcels: { parcel: [{ reference: "RALE20002", description: "Clothing", count: 1 }] },
  });
});

test("a collection window that has already started is booked from a few minutes from now", () => {
  const late = new Date("2026-12-14T10:20:00Z");
  expect(sameDayBooking("APIM1", "4V", parcel, late).collection.earliestTime).toBe("2026-12-14T10:25:00.000Z");
});

test("an address longer than CitySprint's 60 characters goes over two lines, split between words", () => {
  const long = { ...parcel, seller: { ...parcel.seller, address: "The Old Granary, Flat 12, Building C, 140 Kingsland High Street, Dalston", town: "London Borough of Hackney, London" } };
  const { address } = sameDayBooking("APIM1", "4V", long, NOW).collection;

  expect(address).toEqual({
    addressLine1: "The Old Granary, Flat 12, Building C, 140 Kingsland High",
    addressLine2: "Street, Dalston",
    town: "London Borough of Hackney, Lon",
    postcode: "E8 3PN",
  });
});

test("a next day booking collects in the seller's 2 hour window and arrives by the end of the next working day", () => {
  expect(nextDayBooking("APIM1", parcel)).toEqual({
    accountNumber: "APIM1",
    contact: { name: "RALE" },
    invoiceReferences: { reference1: "RALE20002" },
    serviceRequirement: { serviceOption: "UKND" },
    collection: {
      contact: { name: "Ada Lovelace", email: "ada@example.com" },
      address: { addressLine1: "Flat 2, 14 Mare Street", town: "London", postcode: "E8 3PN", residentialAddress: true },
      earliestTime: "2026-12-14T10:00:00.000Z",
      closeTime: "2026-12-14T12:00:00.000Z",
    },
    delivery: {
      contact: { name: "Grace Hopper", email: "grace@example.com" },
      address: { addressLine1: "60 City Road", town: "London", postcode: "EC1V 2NX", residentialAddress: true },
      signatureRequired: false,
    },
    parcels: {
      isDocuments: false,
      attributes: { isHazardous: false, isOversized: false, isStandardShape: true },
      totalParcelCount: 1,
      totalWeightKg: 2,
      parcel: [],
    },
  });
});

test("a booking gives RALE CitySprint's booking number, tracking page, label and cost", () => {
  expect(
    readBooking({
      bookingNumber: 12345678,
      trackingURL: "https://track.citysprint.co.uk/x",
      label: "https://labels.citysprint.co.uk/1.pdf",
      priceBreakdown: { totalBookingPrice: 13.7 },
    }),
  ).toEqual({ reference: "12345678", trackingUrl: "https://track.citysprint.co.uk/x", labelUrl: "https://labels.citysprint.co.uk/1.pdf", costPence: 1370 });
  expect(readBooking({ bookingNumber: "1234567" })).toEqual({ reference: "1234567", trackingUrl: null, labelUrl: null, costPence: null });
  expect(readBooking({ errors: [{ message: "Invalid request" }] })).toBeNull();
  expect(readBooking({ bookingNumber: "12 34" })).toBeNull();
});

test("a CitySprint status message only names the booking to look up", () => {
  expect(readStatusWebhook({ bookingNumber: "12345678", statusDetails: { type: "COLLECTED", timeStamp: "2026-12-14T10:30:00Z" } })).toEqual({
    reference: "12345678",
  });
  expect(readStatusWebhook({ tracking_number: "CS10035521" })).toEqual({ reference: "CS10035521" });
  expect(readStatusWebhook({ bookingNumber: "../admin" })).toEqual({ message: "Send a booking number." });
  expect(readStatusWebhook(null)).toEqual({ message: "Send a booking number." });
});

test("same day tracking: collected, then delivered when the courier completes the drop", () => {
  const events = [
    { type: "JOB COMPLETED", timeStamp: "2026-12-14T12:31:00Z" },
    { type: "STOP COMPLETED", timeStamp: "2026-12-14T12:30:00Z", proofOfVisit: { name: "Grace" } },
    { type: "ARRIVED AT", timeStamp: "2026-12-14T12:25:00Z" },
    { type: "COLLECTED", timeStamp: "2026-12-14T10:40:00Z" },
    { type: "ARRIVED AT", timeStamp: "2026-12-14T10:35:00Z" },
    { type: "BOOKING CONFIRMATION", timeStamp: "2026-12-14T09:00:00Z" },
  ];

  expect(trackingUpdates("12345678", events)).toEqual([
    { eventId: "citysprint-12345678-collected", reference: "12345678", stage: "collected", occurredAt: "2026-12-14T10:40:00.000Z" },
    { eventId: "citysprint-12345678-delivered", reference: "12345678", stage: "delivered", occurredAt: "2026-12-14T12:30:00.000Z" },
  ]);
});

test("a parcel left safe is delivered; nothing to deliver, a failed collection or a cancellation is a failed delivery", () => {
  const collected = { type: "COLLECTED", timeStamp: "2026-12-14T10:40:00Z" };
  const leftSafe = { type: "STOP COMPLETED", timeStamp: "2026-12-14T12:30:00Z", stopIssue: { code: "NOONEHOME" }, proofOfVisit: { photos: [{ type: "Leave Safe" }] } };
  const nothing = { type: "STOP COMPLETED", timeStamp: "2026-12-14T12:30:00Z", stopIssue: { code: "NTD" } };

  expect(trackingUpdates("1234567", [leftSafe, collected]).map((update) => update.stage)).toEqual(["collected", "delivered"]);
  expect(trackingUpdates("1234567", [nothing, collected]).map((update) => update.stage)).toEqual(["collected", "failed"]);
  expect(trackingUpdates("1234567", [{ type: "COLLECTION FAILED", timeStamp: "2026-12-14T10:40:00Z" }]).map((update) => update.stage)).toEqual(["failed"]);
  expect(trackingUpdates("1234567", [{ type: "BOOKING CANCELLED", timeStamp: "2026-12-14T10:40:00Z" }]).map((update) => update.stage)).toEqual(["failed"]);
});

test("next day tracking also shows when the parcel is out for delivery", () => {
  const events = [
    { type: "STOP COMPLETED", timeStamp: "2026-12-15T11:00:00Z" },
    { type: "TRACK", timeStamp: "2026-12-15T07:30:00Z", event: "OUT FOR DELIVERY" },
    { type: "COLLECTED", timeStamp: "2026-12-14T11:30:00Z" },
    { type: "COLLECTION SCHEDULED", timeStamp: "2026-12-14T09:00:00Z" },
  ];

  expect(trackingUpdates("1234567", events).map((update) => update.stage)).toEqual(["collected", "out_for_delivery", "delivered"]);
});

test("a completed stop before the parcel is collected isn't a delivery, and unreadable events are skipped", () => {
  const events = [{ type: "STOP COMPLETED", timeStamp: "2026-12-14T10:40:00Z" }, { type: "COLLECTED", timeStamp: "not a time" }, "junk"];
  expect(trackingUpdates("1234567", events)).toEqual([]);
});
