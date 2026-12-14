-- O4 Tracking. The courier tells RALE where each parcel is; the app never changes it.
-- C4: a seller's payout is released 2 days after delivery, then sent by the process-deadlines function.
insert into public.business_rules (key, value) values ('payout_release_hours', 48);

create type public.tracking_stage as enum ('booked', 'collected', 'out_for_delivery', 'delivered', 'failed');

alter table public.shipments
  add column tracking public.tracking_stage not null default 'booked',
  add column tracking_updated_at timestamptz,
  add column delivered_at timestamptz;

-- Every courier update, kept once: receiving the same update twice has no extra effect. Admins only.
create table public.courier_events (
  event_id text primary key constraint courier_events_id_length check (char_length(event_id) between 1 and 100),
  courier_reference text not null,
  stage public.tracking_stage not null,
  occurred_at timestamptz not null,
  -- What happened: applied, unknown parcel, or ignored because the parcel had already moved on.
  outcome text not null,
  received_at timestamptz not null default now()
);

alter table public.courier_events enable row level security;
revoke all on public.courier_events from anon, authenticated, service_role;

-- Records a courier update and moves the parcel on. Updates only move forwards, and nothing changes once
-- delivered, so late or repeated updates are harmless. Buyer and seller are told at each stage.
create function public.record_courier_event(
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
    v_outcome := 'unknown';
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

-- Payouts whose release time has passed, for sellers whose Stripe account can be paid. A seller still
-- setting up payouts waits; their payout goes on the first run after setup is finished.
create function public.payouts_to_send()
returns table (payout_id uuid, order_id uuid, amount_pence integer, stripe_account_id text, stripe_payment_intent_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.order_id, p.amount_pence, a.stripe_account_id, o.stripe_payment_intent_id
  from public.payouts p
  join public.orders o on o.id = p.order_id
  join public.payout_accounts a on a.seller_id = p.seller_id
  where p.status = 'pending' and p.release_at <= now() and a.payouts_enabled and o.status = 'placed'
  order by p.release_at
  limit 50;
$$;

-- Marks a payout sent once Stripe has made the transfer, and tells the seller. Safe to run twice.
create function public.mark_payout_sent(p_payout_id uuid, p_transfer_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.payouts;
begin
  update public.payouts set status = 'sent', stripe_transfer_id = p_transfer_id, sent_at = now()
  where id = p_payout_id and status = 'pending'
  returning * into v_payout;
  if not found then
    return false;
  end if;
  insert into public.notifications (user_id, kind, order_id) values (v_payout.seller_id, 'payout_sent', v_payout.order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return true;
end;
$$;

revoke execute on function public.record_courier_event, public.payouts_to_send, public.mark_payout_sent from public, anon, authenticated;
grant execute on function public.record_courier_event, public.payouts_to_send, public.mark_payout_sent to service_role;
