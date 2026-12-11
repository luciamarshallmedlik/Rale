-- C4 Payouts. Sellers set up payouts on Stripe's own pages (Stripe Connect, Express accounts): Stripe
-- checks their ID and takes their bank and tax details, so RALE never holds them. Each placed order owes
-- its seller a payout of the piece prices. Sending it waits for delivery (O4): release_at is set then.

create table public.payout_accounts (
  seller_id uuid primary key references public.profiles (id),
  stripe_account_id text not null unique,
  -- Copied from Stripe each time the seller opens Payouts, so the app can show where setup stands.
  details_submitted boolean not null default false,
  payouts_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create type public.payout_status as enum ('pending', 'sent');

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id),
  seller_id uuid not null references public.profiles (id),
  amount_pence integer not null constraint payouts_amount_positive check (amount_pence > 0),
  status public.payout_status not null default 'pending',
  -- When the money may go: 2 days after delivery (O4), later if a dispute is open (R2). Null until delivered.
  release_at timestamptz,
  stripe_transfer_id text unique,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index payouts_seller on public.payouts (seller_id, created_at desc);

alter table public.payout_accounts enable row level security;
alter table public.payouts enable row level security;

create policy "Sellers see their own payout setup" on public.payout_accounts for select to authenticated
  using (seller_id = (select auth.uid()));
create policy "Sellers see their own payouts" on public.payouts for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.payout_accounts, public.payouts from anon, authenticated, service_role;
grant select on public.payout_accounts, public.payouts to authenticated;
-- The payout-setup function looks up a seller's Stripe account before creating one.
grant select on public.payout_accounts to service_role;

-- Remembers the seller's Stripe account. If two requests race, the first one saved wins and is returned.
create function public.save_payout_account(p_seller_id uuid, p_stripe_account_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_id text;
begin
  insert into public.payout_accounts (seller_id, stripe_account_id)
  values (p_seller_id, p_stripe_account_id)
  on conflict (seller_id) do nothing;
  select stripe_account_id into v_account_id from public.payout_accounts where seller_id = p_seller_id;
  return v_account_id;
end;
$$;

create function public.set_payout_account_status(p_seller_id uuid, p_details_submitted boolean, p_payouts_enabled boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payout_accounts
  set details_submitted = p_details_submitted, payouts_enabled = p_payouts_enabled, updated_at = now()
  where seller_id = p_seller_id;
$$;

revoke execute on function public.save_payout_account, public.set_payout_account_status from public, anon, authenticated;
grant execute on function public.save_payout_account, public.set_payout_account_status to service_role;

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
  -- The seller gets 100% of the piece prices. Postage and the buyer protection fee stay with RALE.
  insert into public.payouts (order_id, seller_id, amount_pence)
  values (p_order_id, v_order.seller_id, v_order.items_pence)
  on conflict (order_id) do nothing;
  return 'placed';
end;
$$;

-- Orders placed before this change owe their sellers too.
insert into public.payouts (order_id, seller_id, amount_pence)
select id, seller_id, items_pence from public.orders where status = 'placed'
on conflict (order_id) do nothing;
