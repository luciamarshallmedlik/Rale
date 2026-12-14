// O2: the seller confirms a sale (or accepts a same day or next day request) by booking a collection or
// choosing to drop the parcel off. "slots" lists the collection windows; "collection" books one;
// "drop_off" gets a drop off code; "decline" turns a request down.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { bookCollection, registerDropOff } from "./courier.ts";
import { arrivalFrom, collectionSlots, dropOffBy, londonDate, readRequest } from "./delivery.ts";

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

  let shipment: { method: "collection" | "drop_off"; startsAt: string | null; dropOffBy: string | null; sentOn: string };
  if (arrange.action === "collection") {
    if (!order.collection_postcode) {
      return json({ error: "Add the address couriers collect from first." }, 409);
    }
    if (!slots.includes(arrange.startsAt)) {
      return json({ error: "That collection time isn't available any more. Choose another." }, 409);
    }
    shipment = { method: "collection", startsAt: arrange.startsAt, dropOffBy: null, sentOn: londonDate(new Date(arrange.startsAt)) };
  } else {
    const lastDay = dropOffBy(order.delivery_speed, now);
    shipment = { method: "drop_off", startsAt: null, dropOffBy: lastDay, sentOn: lastDay };
  }

  try {
    const booking = shipment.startsAt
      ? await bookCollection({ orderNumber: order.order_number, startsAt: shipment.startsAt, postcode: order.collection_postcode ?? "" })
      : await registerDropOff({ orderNumber: order.order_number, dropOffBy: shipment.sentOn });
    const { error } = await admin.rpc("save_shipment", {
      p_order_id: arrange.orderId,
      p_seller_id: sellerId,
      p_method: shipment.method,
      p_collection_starts_at: shipment.startsAt,
      p_drop_off_by: shipment.dropOffBy,
      p_courier_reference: booking.reference,
      p_arrives_on: arrivalFrom(order.delivery_speed, shipment.sentOn),
    });
    if (error) {
      console.error("Saving shipment failed", error);
      return json({ error: error.code === "22023" ? tooLate : TRY_AGAIN }, error.code === "22023" ? 409 : 500);
    }
  } catch (error) {
    console.error("Booking with the courier failed", error);
    return json({ error: TRY_AGAIN }, 502);
  }
  return json({ arranged: true });
});
