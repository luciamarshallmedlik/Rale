-- C2 Checkout, C3 Fees, C5 Stripe webhooks.
-- The create-checkout Edge Function prices an order and opens a Stripe Checkout page. Stripe only
-- authorises the card. When Stripe tells the stripe-webhook function the card is authorised,
-- complete_order checks every piece is still for sale and marks it sold in one transaction, then the
-- function takes the payment. If a piece has sold in the meantime the authorisation is cancelled, so
-- the buyer is never charged. Orders change only through these functions, which only service_role can run.

create type public.order_status as enum ('awaiting_payment', 'placed', 'payment_failed', 'expired');

create sequence public.order_number_seq start 20001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  -- No hyphen: the app never shows "-".
  order_number text not null unique default 'RALE' || nextval('public.order_number_seq'),
  -- Orders are financial records, so an account with orders can't be deleted out from under them.
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  status public.order_status not null default 'awaiting_payment',
  delivery_speed public.delivery_speed not null,
  delivery_name text not null constraint orders_delivery_name_length check (char_length(delivery_name) between 1 and 80),
  delivery_address text not null constraint orders_delivery_address_length check (char_length(delivery_address) between 1 and 200),
  delivery_town text not null constraint orders_delivery_town_length check (char_length(delivery_town) between 1 and 60),
  delivery_postcode text not null constraint orders_delivery_postcode_format check (delivery_postcode ~ '^[A-Z]{1,2}[0-9][A-Z0-9]? [0-9][A-Z]{2}$'),
  items_pence integer not null constraint orders_items_positive check (items_pence > 0),
  postage_pence integer not null constraint orders_postage_not_negative check (postage_pence >= 0),
  fee_pence integer not null constraint orders_fee_not_negative check (fee_pence >= 0),
  total_pence integer generated always as (items_pence + postage_pence + fee_pence) stored,
  arrives_on date not null,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  -- Titles of pieces that sold before the payment went through, shown to the buyer.
  unavailable_titles text[] not null default '{}',
  created_at timestamptz not null default now(),
  placed_at timestamptz,
  constraint orders_buyer_is_not_seller check (buyer_id <> seller_id)
);

create index orders_buyer on public.orders (buyer_id, created_at desc);
create index orders_seller on public.orders (seller_id, created_at desc);

create table public.order_items (
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid not null references public.listings (id),
  -- Kept as they were at checkout, so later edits to the listing don't change the receipt.
  title text not null,
  price_pence integer not null constraint order_items_price_positive check (price_pence > 0),
  primary key (order_id, listing_id)
);

create index order_items_listing on public.order_items (listing_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Buyers and sellers see their orders" on public.orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));
create policy "Buyers and sellers see what's in their orders" on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.buyer_id = (select auth.uid()) or o.seller_id = (select auth.uid()))
  ));

-- Nobody writes orders directly; the functions below do it.
revoke all on public.orders, public.order_items from anon, authenticated, service_role;
grant select on public.orders, public.order_items to authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated, service_role;

grant select on public.postage_prices to service_role;

-- What create-checkout needs to price the chosen pieces. "buyable" matches the rules for who can see
-- and buy a listing: live, seller not suspended, brand not banned.
create function public.checkout_pieces(p_listing_ids uuid[])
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
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false)
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where l.id = any (p_listing_ids) and l.status <> 'deleted';
$$;

-- Same rule as a seller's collection address. Takes a postcode already in "E8 3PN" form.
create function public.postcode_in_london(p_postcode text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.london_postcodes
    where code in (split_part(p_postcode, ' ', 1), substring(split_part(p_postcode, ' ', 1) from '^[A-Z]+'))
  );
$$;

-- Saves an order priced by create-checkout, with its pieces, in one go.
create function public.create_order(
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
    sum(l.price_pence), p_postage_pence, p_fee_pence, p_arrives_on
  from public.listings l
  where l.id = any (p_listing_ids)
  returning * into v_order;

  insert into public.order_items (order_id, listing_id, title, price_pence)
  select v_order.id, l.id, l.title, l.price_pence
  from public.listings l
  where l.id = any (p_listing_ids);

  return v_order;
end;
$$;

create function public.set_order_checkout_session(p_order_id uuid, p_session_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.orders set stripe_checkout_session_id = p_session_id where id = p_order_id;
$$;

-- Called when Stripe says the card is authorised. Safe to run twice: only an order still awaiting
-- payment changes. Returns the order's status afterwards, which tells the webhook whether to take the
-- payment ('placed') or cancel it ('payment_failed').
create function public.complete_order(p_order_id uuid, p_payment_intent_id text, p_amount_pence integer)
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
  if v_order.status <> 'awaiting_payment' then
    return v_order.status;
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
    and not (l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false) and l.price_pence = oi.price_pence);

  if cardinality(v_unavailable) > 0 then
    update public.orders
    set status = 'payment_failed', unavailable_titles = v_unavailable, stripe_payment_intent_id = p_payment_intent_id
    where id = p_order_id;
    return 'payment_failed';
  end if;

  update public.listings set status = 'sold' where id = any (v_listing_ids);
  update public.orders
  set status = 'placed', placed_at = now(), stripe_payment_intent_id = p_payment_intent_id
  where id = p_order_id;
  delete from public.bag_items where user_id = v_order.buyer_id and listing_id = any (v_listing_ids);
  return 'placed';
end;
$$;

-- Called when the Stripe Checkout page times out unpaid. Safe to run twice.
create function public.expire_order(p_order_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.orders set status = 'expired' where id = p_order_id and status = 'awaiting_payment';
$$;

revoke execute on function
  public.checkout_pieces, public.postcode_in_london, public.create_order, public.set_order_checkout_session,
  public.complete_order, public.expire_order
from public, anon, authenticated;
grant execute on function
  public.checkout_pieces, public.postcode_in_london, public.create_order, public.set_order_checkout_session,
  public.complete_order, public.expire_order
to service_role;
