// O2: the seller confirms a sale (or accepts a same day or next day request) by choosing a collection time.
// "slots" lists the collection windows; "collection" chooses one; "decline" turns a request down.
// The courier is booked once the order is paid: straight away for a standard sale, after the buyer pays
// for an accepted request (stripe-webhook). process-deadlines retries any booking that failed.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { bookPaidShipments } from "../_shared/courier-bookings.ts";
import { arrivalFrom, collectionSlots, londonDate, readRequest } from "./delivery.ts";

// Web pages that may call this function. The phone app isn't a web page, so it needs no entry. Add the real site in M4.
const WEB_ORIGINS = ["http://localhost:8081"];
const TRY_AGAIN = "Booking isn't working right now. Try again.";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin || !WEB_ORIGINS.includes(origin)) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) {
    return json({ error: "Sign in to arrange delivery." }, 401);
  }
  const sellerId = auth.user.id;

  const arrange = readRequest(await request.json().catch(() => null));
  if ("message" in arrange) {
    return json({ error: arrange.message }, 400);
  }

  const { data: orders, error: loadError } = await admin.rpc("delivery_to_arrange", {
    p_order_id: arrange.orderId,
    p_seller_id: sellerId,
  });
  if (loadError) {
    console.error("Loading order to arrange failed", loadError);
    return json({ error: TRY_AGAIN }, 500);
  }
  const order = orders?.[0];
  if (!order) {
    return json({ error: "We couldn't find that sale." }, 404);
  }
  if (order.arranged) {
    return json({ error: "Delivery for this sale is already arranged." }, 409);
  }
  const now = new Date();
  const tooLate = order.status === "requested" ? "The time to answer this request has passed." : "The deadline to confirm this sale has passed.";
  if (!order.confirm_by || now > new Date(order.confirm_by)) {
    return json({ error: tooLate }, 409);
  }

  if (arrange.action === "decline") {
    if (order.status !== "requested") {
      return json({ error: "Only a request can be declined." }, 409);
    }
    const { error } = await admin.rpc("decline_request", { p_order_id: arrange.orderId, p_seller_id: sellerId });
    if (error) {
      console.error("Declining request failed", error);
      return json({ error: error.code === "22023" ? tooLate : TRY_AGAIN }, error.code === "22023" ? 409 : 500);
    }
    return json({ declined: true });
  }

  const slots = collectionSlots(order.delivery_speed, now);
  if (arrange.action === "slots") {
    return json({ slots, has_collection_address: order.collection_postcode !== null });
  }

  if (!order.collection_postcode) {
    return json({ error: "Add the address couriers collect from first." }, 409);
  }
  if (!slots.includes(arrange.startsAt)) {
    return json({ error: "That collection time isn't available any more. Choose another." }, 409);
  }
  const { error } = await admin.rpc("save_shipment", {
    p_order_id: arrange.orderId,
    p_seller_id: sellerId,
    p_method: "collection",
    p_collection_starts_at: arrange.startsAt,
    p_drop_off_by: null,
    p_courier_reference: null,
    p_arrives_on: arrivalFrom(order.delivery_speed, londonDate(new Date(arrange.startsAt))),
  });
  if (error) {
    console.error("Saving shipment failed", error);
    return json({ error: error.code === "22023" ? tooLate : TRY_AGAIN }, error.code === "22023" ? 409 : 500);
  }
  if (order.status === "placed") {
    // A failed booking is recorded and retried by process-deadlines; the seller's choice is already saved.
    await bookPaidShipments(admin, arrange.orderId).catch((bookError) => console.error("Booking after confirming failed", arrange.orderId, bookError));
  }
  return json({ arranged: true });
});
