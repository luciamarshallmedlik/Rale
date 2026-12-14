-- Returning a disputed piece: RALE books a courier to collect it from the buyer and take it back to the
-- seller. Once it's delivered back, the deadline job refunds everything the buyer paid and the seller's payout
-- is cancelled. Until M4 the courier is a stand-in, as for orders.
create table public.return_shipments (
  order_id uuid primary key references public.disputes (order_id) on delete cascade,
  -- The start of the 2-hour window when the courier collects from the buyer.
  collection_starts_at timestamptz not null,
  courier_reference text not null unique constraint return_shipments_reference_format check (courier_reference ~ '^[A-Z0-9]{6,20}$'),
  tracking public.tracking_stage not null default 'booked',
  tracking_updated_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.return_shipments enable row level security;

create policy "Buyers and sellers see how a return travels" on public.return_shipments for select to authenticated
  using (exists (
    select 1 from public.disputes d
    where d.order_id = return_shipments.order_id and (d.buyer_id = (select auth.uid()) or d.seller_id = (select auth.uid()))
  ));

revoke all on public.return_shipments from anon, authenticated, service_role;
grant select on public.return_shipments to authenticated;

-- What the courier needs to book a return. Nothing when this buyer has no return to book.
create function public.return_to_book(p_order_id uuid, p_buyer_id uuid)
returns table (order_number text, buyer_postcode text, seller_postcode text, booked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_number, o.delivery_postcode,
    (select ss.collection_postcode from public.seller_settings ss where ss.seller_id = d.seller_id),
    exists (select 1 from public.return_shipments r where r.order_id = d.order_id)
  from public.disputes d
  join public.orders o on o.id = d.order_id
  where d.order_id = p_order_id and d.buyer_id = p_buyer_id and d.status = 'return_due';
$$;

create function public.save_return_shipment(p_order_id uuid, p_buyer_id uuid, p_starts_at timestamptz, p_courier_reference text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
begin
  select * into v_dispute from public.disputes where order_id = p_order_id and buyer_id = p_buyer_id for update;
  if not found or v_dispute.status <> 'return_due' then
    return 'not_open';
  end if;
  insert into public.return_shipments (order_id, collection_starts_at, courier_reference)
  values (p_order_id, p_starts_at, p_courier_reference)
  on conflict (order_id) do nothing;
  if not found then
    return 'already_booked';
  end if;
  insert into public.notifications (user_id, kind, order_id) values (v_dispute.seller_id, 'return_booked', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'booked';
end;
$$;

create or replace function public.record_courier_event(
  p_event_id text,
  p_courier_reference text,
  p_stage public.tracking_stage,
  p_occurred_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shipment public.shipments;
  v_return public.return_shipments;
  v_order public.orders;
  v_outcome text;
  v_kind public.notification_kind;
  v_order_rank constant public.tracking_stage[] := array['booked', 'collected', 'out_for_delivery', 'failed', 'delivered'];
begin
  if p_stage = 'booked' then
    raise exception 'Booked is where every parcel starts, not an update' using errcode = '22023';
  end if;
  if exists (select 1 from public.courier_events where event_id = p_event_id) then
    return 'duplicate';
  end if;

  select * into v_shipment from public.shipments where courier_reference = p_courier_reference for update;
  if not found then
    select * into v_return from public.return_shipments where courier_reference = p_courier_reference for update;
  end if;
  if v_shipment.order_id is null and v_return.order_id is null then
    v_outcome := 'unknown';
  elsif v_return.order_id is not null then
    -- A return: the deadline job refunds the buyer once it's delivered back to the seller.
    if array_position(v_order_rank, p_stage) <= array_position(v_order_rank, v_return.tracking) then
      v_outcome := 'ignored';
    else
      v_outcome := 'applied';
      update public.return_shipments
      set tracking = p_stage,
          tracking_updated_at = p_occurred_at,
          delivered_at = case when p_stage = 'delivered' then p_occurred_at else delivered_at end
      where order_id = v_return.order_id;
    end if;
  elsif array_position(v_order_rank, p_stage) <= array_position(v_order_rank, v_shipment.tracking) then
    v_outcome := 'ignored';
  else
    v_outcome := 'applied';
    update public.shipments
    set tracking = p_stage,
        tracking_updated_at = p_occurred_at,
        delivered_at = case when p_stage = 'delivered' then p_occurred_at else delivered_at end
    where order_id = v_shipment.order_id;

    select * into v_order from public.orders where id = v_shipment.order_id;
    v_kind := case p_stage when 'failed' then 'delivery_failed' else p_stage::text end::public.notification_kind;
    insert into public.notifications (user_id, kind, order_id)
    values (v_order.buyer_id, v_kind, v_order.id), (v_order.seller_id, v_kind, v_order.id)
    on conflict (user_id, kind, order_id) do nothing;

    if p_stage = 'delivered' then
      update public.payouts
      set release_at = p_occurred_at + make_interval(hours => (select value from public.business_rules where key = 'payout_release_hours'))
      where order_id = v_order.id and status = 'pending';
    end if;
  end if;

  insert into public.courier_events (event_id, courier_reference, stage, occurred_at, outcome)
  values (p_event_id, p_courier_reference, p_stage, p_occurred_at, v_outcome)
  on conflict (event_id) do nothing;
  return v_outcome;
end;
$$;

-- Returns delivered back to the seller whose buyer hasn't been refunded yet.
create function public.returns_to_refund()
returns table (order_id uuid, stripe_payment_intent_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.order_id, o.stripe_payment_intent_id
  from public.disputes d
  join public.return_shipments r on r.order_id = d.order_id
  join public.orders o on o.id = d.order_id
  where d.status = 'return_due' and r.delivered_at is not null
  order by r.delivered_at
  limit 50;
$$;

-- Once Stripe has refunded the buyer in full: closes the dispute and cancels the seller's payout. Safe to run twice.
create function public.mark_return_refunded(p_order_id uuid, p_refund_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
begin
  update public.disputes set status = 'refunded', stripe_refund_id = p_refund_id, closed_at = now()
  where order_id = p_order_id and status = 'return_due'
  returning * into v_dispute;
  if not found then
    return false;
  end if;
  update public.payouts set status = 'cancelled' where order_id = p_order_id and status = 'pending';
  insert into public.notifications (user_id, kind, order_id)
  values (v_dispute.buyer_id, 'return_refunded', p_order_id), (v_dispute.seller_id, 'return_refunded', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return true;
end;
$$;

revoke execute on function public.return_to_book, public.save_return_shipment, public.returns_to_refund, public.mark_return_refunded
  from public, anon, authenticated;
grant execute on function public.return_to_book, public.save_return_shipment, public.returns_to_refund, public.mark_return_refunded
  to service_role;
