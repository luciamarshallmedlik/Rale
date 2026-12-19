-- O2 and O4 with the real CitySprint. A seller now picks a collection time; RALE books the courier only once
-- the order is paid (straight away for standard, after the buyer pays for an accepted request), so a
-- shipment has no courier reference until then. Drop off is gone for new shipments (CitySprint has no API
-- for it yet); old drop off rows stay as they were.

alter table public.shipments
  alter column courier_reference drop not null,
  -- Who carries it: RALE's stand-in until CitySprint's keys are set, and always for standard for now.
  add column courier text not null default 'standin' constraint shipments_courier check (courier in ('standin', 'citysprint')),
  add column tracking_url text constraint shipments_tracking_url check (tracking_url ~ '^https://' and char_length(tracking_url) <= 500),
  add column label_url text constraint shipments_label_url check (label_url ~ '^https://' and char_length(label_url) <= 500),
  -- What CitySprint charged RALE, with VAT, so it can be compared with the postage the buyer paid.
  add column courier_cost_pence integer constraint shipments_courier_cost check (courier_cost_pence >= 0),
  -- Set while a booking is being made, so two runs never book the same parcel twice.
  add column booking_claimed_at timestamptz,
  -- Why the last booking attempt failed, for Admins. Cleared once booked.
  add column booking_error text constraint shipments_booking_error_length check (char_length(booking_error) <= 500);

-- Buyers and sellers see how the order is sent and its tracking, but not what it cost RALE or why a booking failed.
revoke select on public.shipments from authenticated;
grant select (order_id, method, collection_starts_at, drop_off_by, courier_reference, created_at, tracking, tracking_updated_at,
  delivered_at, courier, tracking_url, label_url) on public.shipments to authenticated;

-- What booking needs for paid orders whose courier isn't booked yet: one order, or all of them for the
-- deadline job's retries. Leaves out an order another run claimed less than 15 minutes ago.
create function public.shipments_to_book(p_order_id uuid default null)
returns table (
  order_id uuid, order_number text, delivery_speed public.delivery_speed, collection_starts_at timestamptz,
  seller_name text, seller_email text, collection_address text, collection_town text, collection_postcode text,
  buyer_name text, buyer_email text, delivery_address text, delivery_town text, delivery_postcode text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.order_number, o.delivery_speed, s.collection_starts_at,
    p.display_name, su.email, ss.collection_address, ss.collection_town, ss.collection_postcode,
    o.delivery_name, bu.email, o.delivery_address, o.delivery_town, o.delivery_postcode
  from public.shipments s
  join public.orders o on o.id = s.order_id
  join public.profiles p on p.id = o.seller_id
  join public.seller_settings ss on ss.seller_id = o.seller_id
  join auth.users su on su.id = o.seller_id
  join auth.users bu on bu.id = o.buyer_id
  where s.courier_reference is null
    and s.method = 'collection'
    and o.status = 'placed'
    and ss.collection_postcode is not null
    and (p_order_id is null or o.id = p_order_id)
    and (s.booking_claimed_at is null or s.booking_claimed_at < now() - interval '15 minutes');
$$;

-- Claims an unbooked shipment for one booking attempt. False if it's booked or another run has it.
create function public.claim_courier_booking(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shipments set booking_claimed_at = now()
  where order_id = p_order_id and courier_reference is null
    and (booking_claimed_at is null or booking_claimed_at < now() - interval '15 minutes');
  return found;
end;
$$;

create function public.save_courier_booking(
  p_order_id uuid,
  p_courier text,
  p_courier_reference text,
  p_tracking_url text,
  p_label_url text,
  p_cost_pence integer
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shipments
  set courier = p_courier, courier_reference = p_courier_reference, tracking_url = p_tracking_url, label_url = p_label_url,
      courier_cost_pence = p_cost_pence, booking_error = null
  where order_id = p_order_id and courier_reference is null;
$$;

-- A failed attempt keeps its claim, so the next try waits 15 minutes rather than hammering CitySprint.
create function public.record_booking_failure(p_order_id uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shipments set booking_error = left(p_error, 500) where order_id = p_order_id and courier_reference is null;
$$;

-- CitySprint doesn't resend tracking messages, so the deadline job asks after every parcel still on its way.
create function public.shipments_to_track()
returns table (courier_reference text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.courier_reference from public.shipments s
  where s.courier = 'citysprint' and s.courier_reference is not null and s.tracking not in ('delivered', 'failed');
$$;

-- Only CitySprint bookings are looked up when a status message arrives, so a forged message can't make RALE
-- query anything else.
create function public.is_citysprint_shipment(p_courier_reference text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.shipments where courier = 'citysprint' and courier_reference = p_courier_reference);
$$;

revoke execute on function public.shipments_to_book, public.claim_courier_booking, public.save_courier_booking,
  public.record_booking_failure, public.shipments_to_track, public.is_citysprint_shipment from public, anon, authenticated;
grant execute on function public.shipments_to_book, public.claim_courier_booking, public.save_courier_booking,
  public.record_booking_failure, public.shipments_to_track, public.is_citysprint_shipment to service_role;
