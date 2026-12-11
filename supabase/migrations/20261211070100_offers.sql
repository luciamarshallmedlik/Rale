-- M1 Make an offer. A buyer offers below the price; the seller accepts, counters once or declines; the
-- buyer accepts or declines a counter. Offers and counters expire after 48 hours. An accepted offer holds
-- the piece for that buyer, at that price, for 24 hours. The offers function runs these.
insert into public.business_rules (key, value) values ('offer_expiry_hours', 48), ('offer_hold_hours', 24);

-- The lowest offer a seller will accept. Kept apart from listings, which everyone can read, so buyers
-- never see it.
create table public.listing_offer_floors (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  lowest_offer_pence integer not null constraint listing_offer_floors_range check (lowest_offer_pence between 100 and 1000000)
);

alter table public.listing_offer_floors enable row level security;

create policy "Sellers see the lowest offer on their own listings" on public.listing_offer_floors for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));

revoke all on public.listing_offer_floors from anon, authenticated, service_role;
grant select on public.listing_offer_floors to authenticated;

create type public.offer_status as enum ('pending', 'countered', 'accepted', 'declined');

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  amount_pence integer not null constraint offers_amount_range check (amount_pence between 100 and 1000000),
  counter_pence integer constraint offers_counter_above_offer check (counter_pence > amount_pence),
  status public.offer_status not null default 'pending',
  -- Pending or countered: when the other side must answer by.
  expires_at timestamptz not null,
  -- Accepted: until when the piece is held at the agreed price.
  hold_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offers_not_own check (buyer_id <> seller_id),
  constraint offers_hold_when_accepted check ((status = 'accepted') = (hold_until is not null)),
  constraint offers_counter_when_countered check (status <> 'countered' or counter_pence is not null)
);

create index offers_listing on public.offers (listing_id);
create index offers_buyer on public.offers (buyer_id, created_at desc);
create index offers_seller on public.offers (seller_id, created_at desc);

alter table public.offers enable row level security;

create policy "Buyers and sellers see their own offers" on public.offers for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));

revoke all on public.offers from anon, authenticated, service_role;
grant select on public.offers to authenticated;

-- Offer notifications point at the offer rather than an order.
alter table public.notifications
  add column offer_id uuid references public.offers (id) on delete cascade,
  add constraint notifications_offer_once unique (user_id, kind, offer_id);

-- The price a buyer agreed with the seller, if they have an accepted offer still holding at p_at.
create function public.offer_price(p_listing_id uuid, p_buyer_id uuid, p_at timestamptz)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(o.counter_pence, o.amount_pence)
  from public.offers o
  where o.listing_id = p_listing_id and o.buyer_id = p_buyer_id and o.status = 'accepted' and o.hold_until > p_at
  order by o.hold_until desc
  limit 1;
$$;

-- Held for someone else: by a request waiting for the seller or the buyer's payment (not order p_except),
-- or by another buyer's accepted offer.
drop function public.listing_held(uuid, uuid);
create function public.listing_held(p_listing_id uuid, p_except uuid, p_buyer_id uuid)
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
  ) or exists (
    select 1 from public.offers f
    where f.listing_id = p_listing_id and f.buyer_id is distinct from p_buyer_id and f.status = 'accepted' and f.hold_until > now()
  );
$$;

-- Checkout prices: a buyer with an accepted offer pays the offer price.
drop function public.checkout_pieces(uuid[]);
create function public.checkout_pieces(p_listing_ids uuid[], p_buyer_id uuid)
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
    coalesce(public.offer_price(l.id, p_buyer_id, now()), l.price_pence),
    l.delivery_speeds,
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false) and not public.listing_held(l.id, null, p_buyer_id)
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where l.id = any (p_listing_ids) and l.status <> 'deleted';
$$;

create or replace function public.create_order(
  p_buyer_id uuid,
  p_seller_id uuid,
  p_listing_ids uuid[],
  p_delivery_speed public.delivery_speed,
  p_delivery_name text,
  p_delivery_address text,
  p_delivery_town text,
  p_delivery_postcode text,
  p_postage_pence integer,
  p_fee_pence integer,
  p_arrives_on date
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  insert into public.orders (
    buyer_id, seller_id, delivery_speed, delivery_name, delivery_address, delivery_town, delivery_postcode,
    items_pence, postage_pence, fee_pence, arrives_on
  )
  select
    p_buyer_id, p_seller_id, p_delivery_speed, p_delivery_name, p_delivery_address, p_delivery_town, p_delivery_postcode,
    sum(coalesce(public.offer_price(l.id, p_buyer_id, now()), l.price_pence)), p_postage_pence, p_fee_pence, p_arrives_on
  from public.listings l
  where l.id = any (p_listing_ids)
  returning * into v_order;

  insert into public.order_items (order_id, listing_id, title, price_pence)
  select v_order.id, l.id, l.title, coalesce(public.offer_price(l.id, p_buyer_id, now()), l.price_pence)
  from public.listings l
  where l.id = any (p_listing_ids);

  return v_order;
end;
$$;

-- A piece's price still stands if it matches the listing, or the buyer's offer that held when the order
-- was made: a hold that ends while the buyer is paying doesn't fail the payment.
create function public.price_still_stands(p_listing_id uuid, p_buyer_id uuid, p_ordered_at timestamptz, p_price_pence integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_price_pence = coalesce(public.offer_price(p_listing_id, p_buyer_id, p_ordered_at), l.price_pence)
  from public.listings l
  where l.id = p_listing_id;
$$;

create or replace function public.send_request(p_order_id uuid, p_buyer_id uuid)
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
    where oi.order_id = p_order_id
      and (l.status <> 'live'
        or not public.price_still_stands(l.id, v_order.buyer_id, v_order.created_at, oi.price_pence)
        or public.listing_held(l.id, p_order_id, v_order.buyer_id))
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
      not (l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false))
      or not public.price_still_stands(l.id, v_order.buyer_id, v_order.created_at, oi.price_pence)
      or public.listing_held(l.id, p_order_id, v_order.buyer_id)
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

-- The bag shows the price the buyer will pay, including an accepted offer.
create or replace function public.get_bag()
returns table (
  listing_id uuid,
  added_at timestamptz,
  title text,
  price_pence integer,
  size text,
  front_photo_path text,
  delivery_speeds public.delivery_speed[],
  seller_id uuid,
  seller_username text,
  seller_display_name text,
  seller_avatar_path text,
  seller_is_brand boolean,
  available boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    bi.created_at,
    l.title,
    coalesce(public.offer_price(l.id, auth.uid(), now()), l.price_pence),
    l.size,
    l.front_photo_path,
    l.delivery_speeds,
    p.id,
    p.username,
    p.display_name,
    p.avatar_path,
    p.is_verified_brand,
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false)
  from public.bag_items bi
  join public.listings l on l.id = bi.listing_id
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where bi.user_id = auth.uid()
  order by bi.created_at desc, l.id;
$$;

-- Sets or clears the lowest offer on the seller's own listing. Not a price: it only blocks low offers.
create function public.set_lowest_offer(p_listing_id uuid, p_lowest_offer_pence integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
begin
  select * into v_listing from public.listings where id = p_listing_id and seller_id = auth.uid() and status <> 'deleted';
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
  if p_lowest_offer_pence is null then
    delete from public.listing_offer_floors where listing_id = p_listing_id;
    return;
  end if;
  if p_lowest_offer_pence < 100 or (v_listing.price_pence is not null and p_lowest_offer_pence >= v_listing.price_pence) then
    raise exception 'The lowest offer must be at least £1 and below the price.' using errcode = '22023';
  end if;
  insert into public.listing_offer_floors (listing_id, lowest_offer_pence) values (p_listing_id, p_lowest_offer_pence)
  on conflict (listing_id) do update set lowest_offer_pence = excluded.lowest_offer_pence;
end;
$$;

-- A buyer makes an offer. Returns what happened, and the offer when one was made.
create function public.make_offer(p_listing_id uuid, p_buyer_id uuid, p_amount_pence integer)
returns table (outcome text, offer_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
  v_buyable boolean;
  v_offer_id uuid;
begin
  -- Locked, so an offer and an acceptance on the same piece happen one after the other.
  select * into v_listing from public.listings where id = p_listing_id for update;
  select c.buyable into v_buyable from public.checkout_pieces(array[p_listing_id], p_buyer_id) c;
  if not found or not coalesce(v_buyable, false) then
    return query select 'unavailable', null::uuid;
    return;
  end if;
  if v_listing.seller_id = p_buyer_id then
    return query select 'own_listing', null::uuid;
    return;
  end if;
  if p_amount_pence >= v_listing.price_pence then
    return query select 'not_below_price', null::uuid;
    return;
  end if;
  if p_amount_pence < coalesce((select lowest_offer_pence from public.listing_offer_floors where listing_id = p_listing_id), 100) then
    return query select 'too_low', null::uuid;
    return;
  end if;
  if exists (
    select 1 from public.offers
    where listing_id = p_listing_id and buyer_id = p_buyer_id
      and ((status in ('pending', 'countered') and expires_at > now()) or (status = 'accepted' and hold_until > now()))
  ) then
    return query select 'already_open', null::uuid;
    return;
  end if;

  insert into public.offers (listing_id, buyer_id, seller_id, amount_pence, expires_at)
  values (p_listing_id, p_buyer_id, v_listing.seller_id, p_amount_pence,
    now() + make_interval(hours => (select value from public.business_rules where key = 'offer_expiry_hours')))
  returning id into v_offer_id;
  insert into public.notifications (user_id, kind, offer_id) values (v_listing.seller_id, 'offer', v_offer_id);
  return query select 'made', v_offer_id;
end;
$$;

-- The seller accepts, counters or declines an offer; the buyer accepts or declines a counter. Returns
-- what happened: accepted, countered, declined, unavailable (the piece can't be held), bad_counter, or
-- not_open (not theirs to answer, already answered, or expired).
create function public.answer_offer(p_offer_id uuid, p_user_id uuid, p_action text, p_counter_pence integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.offers;
  v_listing public.listings;
  v_buyable boolean;
  v_seller_turn boolean;
  v_other uuid;
begin
  select * into v_offer from public.offers where id = p_offer_id for update;
  if not found or v_offer.expires_at <= now() then
    return 'not_open';
  end if;
  v_seller_turn := v_offer.status = 'pending' and v_offer.seller_id = p_user_id and p_action in ('accept', 'counter', 'decline');
  if not v_seller_turn and not (v_offer.status = 'countered' and v_offer.buyer_id = p_user_id and p_action in ('accept', 'decline')) then
    return 'not_open';
  end if;
  v_other := case when v_seller_turn then v_offer.buyer_id else v_offer.seller_id end;

  if p_action = 'decline' then
    update public.offers set status = 'declined', updated_at = now() where id = p_offer_id;
    insert into public.notifications (user_id, kind, offer_id) values (v_other, 'offer_declined', p_offer_id)
    on conflict do nothing;
    return 'declined';
  end if;

  select * into v_listing from public.listings where id = v_offer.listing_id for update;
  if p_action = 'counter' then
    if p_counter_pence is null or p_counter_pence <= v_offer.amount_pence or p_counter_pence >= v_listing.price_pence then
      return 'bad_counter';
    end if;
    update public.offers
    set status = 'countered', counter_pence = p_counter_pence, updated_at = now(),
        expires_at = now() + make_interval(hours => (select value from public.business_rules where key = 'offer_expiry_hours'))
    where id = p_offer_id;
    insert into public.notifications (user_id, kind, offer_id) values (v_other, 'offer_countered', p_offer_id)
    on conflict do nothing;
    return 'countered';
  end if;

  select c.buyable into v_buyable from public.checkout_pieces(array[v_offer.listing_id], v_offer.buyer_id) c;
  if not coalesce(v_buyable, false) then
    return 'unavailable';
  end if;
  update public.offers
  set status = 'accepted', updated_at = now(),
      hold_until = now() + make_interval(hours => (select value from public.business_rules where key = 'offer_hold_hours'))
  where id = p_offer_id;
  insert into public.notifications (user_id, kind, offer_id) values (v_other, 'offer_accepted', p_offer_id)
  on conflict do nothing;
  return 'accepted';
end;
$$;

revoke execute on function public.offer_price, public.listing_held, public.checkout_pieces, public.price_still_stands,
  public.make_offer, public.answer_offer from public, anon, authenticated;
grant execute on function public.checkout_pieces, public.make_offer, public.answer_offer to service_role;
revoke execute on function public.set_lowest_offer from public, anon;
grant execute on function public.set_lowest_offer to authenticated;
