-- Same day and next day become requests: the buyer asks, the seller accepts by booking the collection
-- or drop off (or declines), and only then does the buyer pay. Standard is paid straight away and now
-- has 72 hours to confirm.
update public.business_rules set value = 72 where key = 'confirm_standard_hours';
insert into public.business_rules (key, value) values ('pay_after_accept_minutes', 60);

alter table public.orders add column pay_by timestamptz;

-- Placed standard orders not yet confirmed get the longer deadline.
update public.orders o set confirm_by = public.confirm_deadline(o.delivery_speed, o.placed_at)
where o.status = 'placed' and o.delivery_speed = 'standard' and not exists (select 1 from public.shipments s where s.order_id = o.id);

-- A piece is held while a request for it waits for the seller, and while an accepted request waits for
-- the buyer to pay. p_except is the order asking, which its own hold doesn't block.
create function public.listing_held(p_listing_id uuid, p_except uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where oi.listing_id = p_listing_id and o.id is distinct from p_except
      and ((o.status = 'requested' and o.confirm_by > now()) or (o.status = 'accepted' and o.pay_by > now()))
  );
$$;

create or replace function public.checkout_pieces(p_listing_ids uuid[])
returns table (
  id uuid,
  seller_id uuid,
  title text,
  price_pence integer,
  delivery_speeds public.delivery_speed[],
  buyable boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    l.seller_id,
    l.title,
    l.price_pence,
    l.delivery_speeds,
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false) and not public.listing_held(l.id, null)
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where l.id = any (p_listing_ids) and l.status <> 'deleted';
$$;

-- The buyer sends a same day or next day request for an order they've just reviewed. The seller is told
-- and has until confirm_by to answer.
create function public.send_request(p_order_id uuid, p_buyer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_listing_ids uuid[];
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.buyer_id <> p_buyer_id or v_order.status <> 'awaiting_payment'
     or v_order.delivery_speed = 'standard' or v_order.stripe_checkout_session_id is not null then
    raise exception 'No request % to send for this buyer', p_order_id using errcode = 'P0002';
  end if;

  select array_agg(listing_id) into v_listing_ids from public.order_items where order_id = p_order_id;
  -- The same lock as paying, so two buyers can't both hold the same piece.
  perform 1 from public.listings where id = any (v_listing_ids) order by id for update;
  if exists (
    select 1 from public.order_items oi
    join public.listings l on l.id = oi.listing_id
    where oi.order_id = p_order_id and (l.status <> 'live' or l.price_pence <> oi.price_pence or public.listing_held(l.id, p_order_id))
  ) then
    raise exception 'Some pieces in order % are no longer available', p_order_id using errcode = '23505';
  end if;

  update public.orders
  set status = 'requested', confirm_by = public.confirm_deadline(v_order.delivery_speed, now())
  where id = p_order_id;
  insert into public.notifications (user_id, kind, order_id) values (v_order.seller_id, 'request', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
end;
$$;

-- The seller turns a request down. The buyer is told and can check out with standard instead.
create function public.decline_request(p_order_id uuid, p_seller_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.seller_id <> p_seller_id or v_order.status <> 'requested' then
    raise exception 'No request % for this seller', p_order_id using errcode = 'P0002';
  end if;
  if now() > v_order.confirm_by then
    raise exception 'The time to answer request % has passed', p_order_id using errcode = '22023';
  end if;
  update public.orders set status = 'declined' where id = p_order_id;
  insert into public.notifications (user_id, kind, order_id) values (v_order.buyer_id, 'request_declined', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
end;
$$;

drop function public.delivery_to_arrange(uuid, uuid);
create function public.delivery_to_arrange(p_order_id uuid, p_seller_id uuid)
returns table (
  order_number text, status public.order_status, delivery_speed public.delivery_speed, confirm_by timestamptz,
  arranged boolean, collection_postcode text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_number, o.status, o.delivery_speed, o.confirm_by,
    exists (select 1 from public.shipments s where s.order_id = o.id),
    (select ss.collection_postcode from public.seller_settings ss where ss.seller_id = o.seller_id)
  from public.orders o
  where o.id = p_order_id and o.seller_id = p_seller_id and o.status in ('placed', 'requested');
$$;

-- Saving a booking for a request accepts it: the buyer is told and has a short time to pay.
create or replace function public.save_shipment(
  p_order_id uuid,
  p_seller_id uuid,
  p_method public.shipment_method,
  p_collection_starts_at timestamptz,
  p_drop_off_by date,
  p_courier_reference text,
  p_arrives_on date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.seller_id <> p_seller_id or v_order.status not in ('placed', 'requested') then
    raise exception 'No order % to arrange for this seller', p_order_id using errcode = 'P0002';
  end if;
  if now() > v_order.confirm_by then
    raise exception 'The deadline to confirm order % has passed', p_order_id using errcode = '22023';
  end if;

  insert into public.shipments (order_id, method, collection_starts_at, drop_off_by, courier_reference)
  values (p_order_id, p_method, p_collection_starts_at, p_drop_off_by, p_courier_reference)
  on conflict (order_id) do nothing;
  if not found then
    return;
  end if;

  update public.orders set arrives_on = p_arrives_on where id = p_order_id;
  if v_order.status = 'requested' then
    update public.orders
    set status = 'accepted',
        pay_by = least(
          now() + make_interval(mins => (select value from public.business_rules where key = 'pay_after_accept_minutes')),
          case when v_order.delivery_speed = 'same_day' then
            ((now() at time zone 'Europe/London')::date
              + make_time((select value from public.business_rules where key = 'same_day_cutoff_hour'), 0, 0)) at time zone 'Europe/London'
          end
        )
    where id = p_order_id;
    insert into public.notifications (user_id, kind, order_id) values (v_order.buyer_id, 'request_accepted', p_order_id)
    on conflict (user_id, kind, order_id) do nothing;
  end if;
end;
$$;

-- What the pay-request function needs to open Stripe for an accepted request: only the buyer's own,
-- and only while there's still time to pay.
create function public.request_to_pay(p_order_id uuid, p_buyer_id uuid)
returns table (
  order_id uuid, items_pence integer, postage_pence integer, fee_pence integer, pay_by timestamptz,
  stripe_checkout_session_id text, titles text[], prices integer[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.items_pence, o.postage_pence, o.fee_pence, o.pay_by, o.stripe_checkout_session_id,
    array(select oi.title from public.order_items oi where oi.order_id = o.id order by oi.title),
    array(select oi.price_pence from public.order_items oi where oi.order_id = o.id order by oi.title)
  from public.orders o
  where o.id = p_order_id and o.buyer_id = p_buyer_id and o.status = 'accepted' and o.pay_by > now();
$$;

create or replace function public.complete_order(p_order_id uuid, p_payment_intent_id text, p_amount_pence integer)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_listing_ids uuid[];
  v_unavailable text[];
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'No order %', p_order_id using errcode = 'P0002';
  end if;
  -- Already settled: the same payment again gets the same answer; any other payment is refused, so the
  -- webhook cancels it rather than charging the buyer twice.
  if v_order.status not in ('awaiting_payment', 'accepted') then
    return case when v_order.stripe_payment_intent_id = p_payment_intent_id then v_order.status else 'payment_failed' end;
  end if;
  if p_amount_pence <> v_order.total_pence then
    raise exception 'Order % total is % but Stripe authorised %', p_order_id, v_order.total_pence, p_amount_pence
      using errcode = '22023';
  end if;

  select array_agg(oi.listing_id) into v_listing_ids from public.order_items oi where oi.order_id = p_order_id;

  -- Locking the listings means two buyers paying for the same piece can't both get it.
  perform 1 from public.listings where id = any (v_listing_ids) order by id for update;

  select coalesce(array_agg(oi.title order by oi.title), '{}') into v_unavailable
  from public.order_items oi
  join public.listings l on l.id = oi.listing_id
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where oi.order_id = p_order_id
    and (
      not (l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false) and l.price_pence = oi.price_pence)
      or public.listing_held(l.id, p_order_id)
    );

  if cardinality(v_unavailable) > 0 then
    update public.orders
    set status = 'payment_failed', unavailable_titles = v_unavailable, stripe_payment_intent_id = p_payment_intent_id
    where id = p_order_id;
    return 'payment_failed';
  end if;

  update public.listings set status = 'sold' where id = any (v_listing_ids);
  update public.orders
  set status = 'placed', placed_at = now(), confirm_by = public.confirm_deadline(v_order.delivery_speed, now()),
      stripe_payment_intent_id = p_payment_intent_id
  where id = p_order_id;
  delete from public.bag_items where user_id = v_order.buyer_id and listing_id = any (v_listing_ids);
  -- The seller gets 100% of the piece prices. Postage and the buyer protection fee stay with RALE.
  insert into public.payouts (order_id, seller_id, amount_pence)
  values (p_order_id, v_order.seller_id, v_order.items_pence)
  on conflict (order_id) do nothing;
  insert into public.notifications (user_id, kind, order_id)
  values (v_order.seller_id, 'sale', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'placed';
end;
$$;


revoke execute on function public.listing_held, public.send_request, public.decline_request, public.delivery_to_arrange,
  public.request_to_pay from public, anon, authenticated;
grant execute on function public.send_request, public.decline_request, public.delivery_to_arrange, public.request_to_pay
  to service_role;
