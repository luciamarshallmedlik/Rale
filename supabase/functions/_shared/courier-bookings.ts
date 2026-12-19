// O2 and O4: books couriers for paid orders and keeps their tracking up to date. Used by arrange-delivery
// and stripe-webhook (book straight away) and process-deadlines (retry bookings, ask after every parcel).
// Same day and next day go by CitySprint once its secrets are set; standard stays on the stand-in for now.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

import { bookCollection } from "../arrange-delivery/courier.ts";
import { bookWithCitySprint, citySprintConfigured, trackWithCitySprint } from "./citysprint-api.ts";

type ToBook = {
  order_id: string;
  order_number: string;
  delivery_speed: "same_day" | "next_day" | "standard";
  collection_starts_at: string;
  seller_name: string;
  seller_email: string;
  collection_address: string;
  collection_town: string;
  collection_postcode: string;
  buyer_name: string;
  buyer_email: string;
  delivery_address: string;
  delivery_town: string;
  delivery_postcode: string;
};

const webhookUrl = `${Deno.env.get("SUPABASE_URL") ?? ""}/functions/v1/courier-updates`;

async function book(order: ToBook) {
  const speed = order.delivery_speed;
  if (speed === "standard" || !citySprintConfigured()) {
    const standIn = await bookCollection({ orderNumber: order.order_number, startsAt: order.collection_starts_at, postcode: order.collection_postcode });
    return { courier: "standin", reference: standIn.reference, trackingUrl: null, labelUrl: null, costPence: null };
  }
  const booked = await bookWithCitySprint(
    speed,
    {
      orderNumber: order.order_number,
      collectionStartsAt: order.collection_starts_at,
      seller: { name: order.seller_name, email: order.seller_email, address: order.collection_address, town: order.collection_town, postcode: order.collection_postcode },
      buyer: { name: order.buyer_name, email: order.buyer_email, address: order.delivery_address, town: order.delivery_town, postcode: order.delivery_postcode },
      webhookUrl,
    },
    `rale-${order.order_id}`,
  );
  return { courier: "citysprint", ...booked };
}

/** Books every paid, unbooked shipment (or just `orderId`'s). A failure is recorded and retried later. */
export async function bookPaidShipments(admin: SupabaseClient, orderId: string | null): Promise<{ booked: number; failed: number }> {
  const { data, error } = await admin.rpc("shipments_to_book", { p_order_id: orderId });
  if (error) {
    throw error;
  }
  let booked = 0;
  let failed = 0;
  for (const order of (data ?? []) as ToBook[]) {
    const { data: claimed, error: claimError } = await admin.rpc("claim_courier_booking", { p_order_id: order.order_id });
    if (claimError) {
      console.error("Claiming a courier booking failed", order.order_id, claimError);
      failed++;
      continue;
    }
    if (!claimed) {
      continue;
    }
    try {
      const result = await book(order);
      const { error: saveError } = await admin.rpc("save_courier_booking", {
        p_order_id: order.order_id,
        p_courier: result.courier,
        p_courier_reference: result.reference,
        p_tracking_url: result.trackingUrl,
        p_label_url: result.labelUrl,
        p_cost_pence: result.costPence,
      });
      if (saveError) {
        throw saveError;
      }
      booked++;
    } catch (bookError) {
      failed++;
      console.error("Booking the courier failed", order.order_id, bookError);
      const { error: recordError } = await admin.rpc("record_booking_failure", { p_order_id: order.order_id, p_error: String(bookError) });
      if (recordError) {
        console.error("Recording the booking failure failed", order.order_id, recordError);
      }
    }
  }
  return { booked, failed };
}

/** Asks CitySprint where a parcel is and records each new stage. Hearing a stage again changes nothing. */
export async function refreshTracking(admin: SupabaseClient, reference: string): Promise<void> {
  for (const update of await trackWithCitySprint(reference)) {
    const { error } = await admin.rpc("record_courier_event", {
      p_event_id: update.eventId,
      p_courier_reference: update.reference,
      p_stage: update.stage,
      p_occurred_at: update.occurredAt,
    });
    if (error) {
      throw error;
    }
  }
}

/** Refreshes every CitySprint parcel still on its way. One failure doesn't stop the rest. */
export async function trackOpenShipments(admin: SupabaseClient): Promise<{ checked: number; failed: number }> {
  if (!citySprintConfigured()) {
    return { checked: 0, failed: 0 };
  }
  const { data, error } = await admin.rpc("shipments_to_track");
  if (error) {
    throw error;
  }
  let failed = 0;
  for (const { courier_reference } of (data ?? []) as { courier_reference: string }[]) {
    try {
      await refreshTracking(admin, courier_reference);
    } catch (trackError) {
      failed++;
      console.error("Checking CitySprint tracking failed", courier_reference, trackError);
    }
  }
  return { checked: (data ?? []).length, failed };
}
