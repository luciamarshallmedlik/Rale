-- S7 Business seller labels and R1 Change of mind returns from a business seller.
-- Sellers declare once whether they're an individual or a business. Orders remember whether the seller was a
-- business when it was bought, because that decides the buyer's right to cancel. Buyers of business sellers
-- can return chosen pieces within 14 days of delivery, paying the return postage out of the refund. RALE books
-- the courier, as for dispute returns, and refunds once the pieces are back. Business sellers are paid 14 days
-- after delivery, so a refund never has to be clawed back.
insert into public.business_rules (key, value) values ('cooling_off_days', 14);

create type public.seller_kind as enum ('individual', 'business');

alter table public.profiles add column seller_kind public.seller_kind;

-- Verified brands are always businesses.
create function public.is_business_seller(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select seller_kind = 'business' or is_verified_brand from public.profiles where id = p_seller_id), false);
$$;

-- Declared once. Changing it later comes with Settings (A4).
create function public.set_seller_kind(p_kind public.seller_kind)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind is null then
    raise exception 'Choose individual or business.' using errcode = '22023';
  end if;
  update public.profiles set seller_kind = p_kind where id = auth.uid() and seller_kind is null;
  if not found then
    raise exception 'You''ve already told us how you sell.' using errcode = '22023';
  end if;
end;
$$;

-- Pieces the law excludes from change of mind returns, such as pierced earrings with a broken hygiene seal.
alter table public.listings add column no_change_of_mind_return boolean not null default false;

create function public.set_change_of_mind_exempt(p_listing_id uuid, p_exempt boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.listings set no_change_of_mind_return = coalesce(p_exempt, false)
  where id = p_listing_id and seller_id = auth.uid() and status not in ('deleted', 'sold');
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
end;
$$;

alter table public.orders add column from_business boolean not null default false;

create function public.remember_business_seller()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.from_business := public.is_business_seller(new.seller_id);
  return new;
end;
$$;

create trigger orders_remember_business_seller before insert on public.orders
  for each row execute function public.remember_business_seller();

create type public.change_of_mind_status as enum ('requested', 'refunded');

create table public.change_of_mind_returns (
  order_id uuid primary key references public.orders (id),
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  listing_ids uuid[] not null constraint change_of_mind_pieces check (cardinality(listing_ids) >= 1),
  -- What the returned pieces cost, the original postage when everything goes back, and the return postage
  -- the buyer pays. The refund is the first two less the third.
  items_pence integer not null constraint change_of_mind_items_positive check (items_pence > 0),
  postage_refund_pence integer not null constraint change_of_mind_postage_not_negative check (postage_refund_pence >= 0),
  return_postage_pence integer not null constraint change_of_mind_return_postage_not_negative check (return_postage_pence >= 0),
  refund_pence integer generated always as (items_pence + postage_refund_pence - return_postage_pence) stored
    constraint change_of_mind_refund_positive check (refund_pence > 0),
  status public.change_of_mind_status not null default 'requested',
  stripe_refund_id text unique,
  created_at timestamptz not null default now(),
  refunded_at timestamptz
);

alter table public.change_of_mind_returns enable row level security;

create policy "Buyers and sellers see their own returns" on public.change_of_mind_returns for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));

revoke all on public.change_of_mind_returns from anon, authenticated, service_role;
grant select on public.change_of_mind_returns to authenticated;

-- Return shipments now carry change of mind returns too, so they belong to the order rather than the dispute.
alter table public.return_shipments drop constraint return_shipments_order_id_fkey;
alter table public.return_shipments add constraint return_shipments_order_id_fkey
  foreign key (order_id) references public.orders (id) on delete cascade;
drop policy "Buyers and sellers see how a return travels" on public.return_shipments;
create policy "Buyers and sellers see how a return travels" on public.return_shipments for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = return_shipments.order_id and (o.buyer_id = (select auth.uid()) or o.seller_id = (select auth.uid()))
  ));

-- The buyer asks to return chosen pieces for a change of mind. Returns what happened.
create function public.request_change_of_mind_return(p_order_id uuid, p_buyer_id uuid, p_listing_ids uuid[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_delivered_at timestamptz;
  v_items integer;
  v_return_postage integer;
  v_all boolean;
begin
  select * into v_order from public.orders where id = p_order_id and buyer_id = p_buyer_id for update;
  if not found then
    return 'not_found';
  end if;
  if not v_order.from_business then
    return 'not_business';
  end if;
  if exists (select 1 from public.change_of_mind_returns where order_id = p_order_id) then
    return 'already_requested';
  end if;
  if exists (select 1 from public.disputes where order_id = p_order_id) then
    return 'dispute_open';
  end if;
  select delivered_at into v_delivered_at from public.shipments where order_id = p_order_id;
  if v_order.status <> 'placed' or v_delivered_at is null then
    return 'not_delivered';
  end if;
  if now() > v_delivered_at + make_interval(days => (select value from public.business_rules where key = 'cooling_off_days')) then
    return 'too_late';
  end if;
  if cardinality(coalesce(p_listing_ids, '{}')) = 0
     or cardinality(p_listing_ids) <> (select count(distinct x) from unnest(p_listing_ids) x)
     or exists (
       select 1 from unnest(p_listing_ids) as chosen(listing_id)
       where not exists (select 1 from public.order_items i where i.order_id = p_order_id and i.listing_id = chosen.listing_id)
          or exists (select 1 from public.listings l where l.id = chosen.listing_id and l.no_change_of_mind_return)
     ) then
    return 'bad_pieces';
  end if;

  select sum(price_pence) into v_items from public.order_items where order_id = p_order_id and listing_id = any (p_listing_ids);
  v_all := cardinality(p_listing_ids) = (select count(*) from public.order_items where order_id = p_order_id);
  select price_pence into v_return_postage from public.postage_prices where speed = 'standard';
  if v_items + (case when v_all then v_order.postage_pence else 0 end) - coalesce(v_return_postage, 0) <= 0 then
    return 'too_small';
  end if;

  insert into public.change_of_mind_returns (order_id, buyer_id, seller_id, listing_ids, items_pence, postage_refund_pence, return_postage_pence)
  values (p_order_id, p_buyer_id, v_order.seller_id, p_listing_ids, v_items,
    case when v_all then v_order.postage_pence else 0 end, coalesce(v_return_postage, 0));
  insert into public.notifications (user_id, kind, order_id) values (v_order.seller_id, 'change_of_mind_return', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'requested';
end;
$$;

create or replace function public.open_dispute(
  p_order_id uuid,
  p_buyer_id uuid,
  p_reason public.dispute_reason,
  p_description text,
  p_photo_paths text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_delivered_at timestamptz;
begin
  select * into v_order from public.orders where id = p_order_id and buyer_id = p_buyer_id for update;
  if not found then
    return 'not_found';
  end if;
  if exists (select 1 from public.disputes where order_id = p_order_id) then
    return 'already_open';
  end if;
  if exists (select 1 from public.change_of_mind_returns where order_id = p_order_id) then
    return 'return_open';
  end if;
  select delivered_at into v_delivered_at from public.shipments where order_id = p_order_id;
  if v_order.status <> 'placed' or v_delivered_at is null then
    return 'not_delivered';
  end if;
  if now() > v_delivered_at + make_interval(hours => (select value from public.business_rules where key = 'dispute_window_hours'))
     or exists (select 1 from public.payouts where order_id = p_order_id and status = 'sent') then
    return 'too_late';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) not between 10 and 2000 then
    return 'bad_description';
  end if;
  if cardinality(coalesce(p_photo_paths, '{}')) > 6 or not public.own_dispute_photos(coalesce(p_photo_paths, '{}'), p_buyer_id, p_order_id) then
    return 'bad_photos';
  end if;
  if p_reason <> 'didnt_arrive' and cardinality(coalesce(p_photo_paths, '{}')) = 0 then
    return 'photos_needed';
  end if;

  insert into public.disputes (order_id, buyer_id, seller_id, reason, description, photo_paths, respond_by)
  values (
    p_order_id, p_buyer_id, v_order.seller_id, p_reason, btrim(p_description), coalesce(p_photo_paths, '{}'),
    now() + make_interval(hours => (select value from public.business_rules where key = 'dispute_response_hours'))
  );
  insert into public.notifications (user_id, kind, order_id) values (v_order.seller_id, 'dispute_opened', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'opened';
end;
$$;

-- What the courier needs to book a return, for a dispute or a change of mind. Nothing when this buyer has
-- no return to book.
drop function public.return_to_book(uuid, uuid);
create function public.return_to_book(p_order_id uuid, p_buyer_id uuid)
returns table (order_number text, buyer_postcode text, seller_postcode text, booked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_number, o.delivery_postcode,
    (select ss.collection_postcode from public.seller_settings ss where ss.seller_id = o.seller_id),
    exists (select 1 from public.return_shipments r where r.order_id = o.id)
  from public.orders o
  where o.id = p_order_id and o.buyer_id = p_buyer_id
    and (
      exists (select 1 from public.disputes d where d.order_id = o.id and d.status = 'return_due')
      or exists (select 1 from public.change_of_mind_returns c where c.order_id = o.id and c.status = 'requested')
    );
$$;

create or replace function public.save_return_shipment(p_order_id uuid, p_buyer_id uuid, p_starts_at timestamptz, p_courier_reference text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id and buyer_id = p_buyer_id for update;
  if not found or not (
    exists (select 1 from public.disputes d where d.order_id = p_order_id and d.status = 'return_due')
    or exists (select 1 from public.change_of_mind_returns c where c.order_id = p_order_id and c.status = 'requested')
  ) then
    return 'not_open';
  end if;
  insert into public.return_shipments (order_id, collection_starts_at, courier_reference)
  values (p_order_id, p_starts_at, p_courier_reference)
  on conflict (order_id) do nothing;
  if not found then
    return 'already_booked';
  end if;
  insert into public.notifications (user_id, kind, order_id) values (v_order.seller_id, 'return_booked', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'booked';
end;
$$;

-- Returns delivered back to the seller whose buyer hasn't been refunded yet. The amount is null for a full
-- refund (a dispute return) and set for a change of mind return.
drop function public.returns_to_refund();
create function public.returns_to_refund()
returns table (order_id uuid, stripe_payment_intent_id text, amount_pence integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.order_id, o.stripe_payment_intent_id, c.refund_pence
  from public.return_shipments r
  join public.orders o on o.id = r.order_id
  left join public.disputes d on d.order_id = r.order_id
  left join public.change_of_mind_returns c on c.order_id = r.order_id
  where r.delivered_at is not null and (d.status = 'return_due' or c.status = 'requested')
  order by r.delivered_at
  limit 50;
$$;

-- Once Stripe has refunded the buyer: closes the dispute or change of mind return. A dispute return cancels
-- the seller's payout; a change of mind return takes the returned pieces off it. Safe to run twice.
create or replace function public.mark_return_refunded(p_order_id uuid, p_refund_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
  v_return public.change_of_mind_returns;
begin
  update public.disputes set status = 'refunded', stripe_refund_id = p_refund_id, closed_at = now()
  where order_id = p_order_id and status = 'return_due'
  returning * into v_dispute;
  if found then
    update public.payouts set status = 'cancelled' where order_id = p_order_id and status = 'pending';
    insert into public.notifications (user_id, kind, order_id)
    values (v_dispute.buyer_id, 'return_refunded', p_order_id), (v_dispute.seller_id, 'return_refunded', p_order_id)
    on conflict (user_id, kind, order_id) do nothing;
    return true;
  end if;

  update public.change_of_mind_returns set status = 'refunded', stripe_refund_id = p_refund_id, refunded_at = now()
  where order_id = p_order_id and status = 'requested'
  returning * into v_return;
  if not found then
    return false;
  end if;
  update public.payouts
  set status = case when amount_pence <= v_return.items_pence then 'cancelled'::public.payout_status else status end,
      amount_pence = case when amount_pence <= v_return.items_pence then amount_pence else amount_pence - v_return.items_pence end
  where order_id = p_order_id and status = 'pending';
  insert into public.notifications (user_id, kind, order_id)
  values (v_return.buyer_id, 'change_of_mind_refunded', p_order_id), (v_return.seller_id, 'change_of_mind_refunded', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return true;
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
      -- A business seller's buyer can return for a change of mind for 14 days, so their payout waits until then.
      set release_at = p_occurred_at + case
        when v_order.from_business then make_interval(days => (select value from public.business_rules where key = 'cooling_off_days'))
        else make_interval(hours => (select value from public.business_rules where key = 'payout_release_hours'))
      end
      where order_id = v_order.id and status = 'pending';
    end if;
  end if;

  insert into public.courier_events (event_id, courier_reference, stage, occurred_at, outcome)
  values (p_event_id, p_courier_reference, p_stage, p_occurred_at, v_outcome)
  on conflict (event_id) do nothing;
  return v_outcome;
end;
$$;

create or replace function public.payouts_to_send()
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
    and not exists (
      select 1 from public.disputes d
      where d.order_id = p.order_id and d.status not in ('partially_refunded', 'withdrawn')
    )
    and not exists (select 1 from public.change_of_mind_returns c where c.order_id = p.order_id and c.status = 'requested')
  order by p.release_at
  limit 50;
$$;

revoke execute on function public.is_business_seller, public.remember_business_seller, public.request_change_of_mind_return,
  public.return_to_book, public.returns_to_refund from public, anon, authenticated;
grant execute on function public.request_change_of_mind_return, public.return_to_book, public.returns_to_refund to service_role;
revoke execute on function public.set_seller_kind, public.set_change_of_mind_exempt from public, anon;
grant execute on function public.set_seller_kind, public.set_change_of_mind_exempt to authenticated;
