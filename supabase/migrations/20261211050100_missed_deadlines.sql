-- O3: what happens when time runs out. The process-deadlines function runs these every few minutes.

-- Unanswered requests and missed confirm deadlines, kept against the seller for Admins to see.
-- Declined requests aren't recorded.
create type public.seller_miss_kind as enum ('unanswered_request', 'missed_confirm');

create table public.seller_misses (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  kind public.seller_miss_kind not null,
  created_at timestamptz not null default now(),
  constraint seller_misses_once unique (order_id, kind)
);

create index seller_misses_seller on public.seller_misses (seller_id, created_at desc);

alter table public.seller_misses enable row level security;

create policy "Sellers see their own missed deadlines" on public.seller_misses for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.seller_misses from anon, authenticated, service_role;
grant select on public.seller_misses to authenticated;

-- Requests that ran out of time. An unanswered one is recorded against the seller and the buyer is told.
-- An accepted one the buyer didn't pay for lapses quietly, after a grace period: Stripe keeps a payment
-- page open for at least 30 minutes, so a buyer who started paying just in time can still finish.
create function public.lapse_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unanswered integer;
  v_unpaid integer;
begin
  with lapsed as (
    update public.orders set status = 'lapsed'
    where status = 'requested' and confirm_by < now()
    returning id, buyer_id, seller_id
  ), missed as (
    insert into public.seller_misses (seller_id, order_id, kind)
    select seller_id, id, 'unanswered_request' from lapsed
    on conflict (order_id, kind) do nothing
  )
  insert into public.notifications (user_id, kind, order_id)
  select buyer_id, 'request_lapsed', id from lapsed
  on conflict (user_id, kind, order_id) do nothing;
  get diagnostics v_unanswered = row_count;

  update public.orders set status = 'lapsed'
  where status = 'accepted' and pay_by < now() - interval '35 minutes';
  get diagnostics v_unpaid = row_count;

  return v_unanswered + v_unpaid;
end;
$$;

-- Paid orders whose seller didn't book a collection or choose drop off in time. The function refunds
-- each one through Stripe, then calls cancel_order.
create function public.orders_to_cancel()
returns table (order_id uuid, stripe_payment_intent_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.stripe_payment_intent_id
  from public.orders o
  where o.status = 'placed' and o.confirm_by < now()
    and not exists (select 1 from public.shipments s where s.order_id = o.id)
  order by o.confirm_by
  limit 50;
$$;

-- Cancels an order its seller didn't confirm, after the buyer has been refunded: the pieces go back on
-- sale, the seller's payout is cancelled, the miss is recorded and the buyer is told. Safe to run twice.
create function public.cancel_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'placed' or v_order.confirm_by >= now()
     or exists (select 1 from public.shipments where order_id = p_order_id) then
    return false;
  end if;

  update public.orders set status = 'cancelled' where id = p_order_id;
  update public.listings set status = 'live'
  where status = 'sold' and id in (select listing_id from public.order_items where order_id = p_order_id);
  update public.payouts set status = 'cancelled' where order_id = p_order_id and status = 'pending';
  insert into public.seller_misses (seller_id, order_id, kind) values (v_order.seller_id, p_order_id, 'missed_confirm')
  on conflict (order_id, kind) do nothing;
  insert into public.notifications (user_id, kind, order_id) values (v_order.buyer_id, 'order_cancelled', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return true;
end;
$$;

revoke execute on function public.lapse_requests, public.orders_to_cancel, public.cancel_order from public, anon, authenticated;
grant execute on function public.lapse_requests, public.orders_to_cancel, public.cancel_order to service_role;
