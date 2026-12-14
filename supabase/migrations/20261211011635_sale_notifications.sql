-- O1: sellers are told about a sale, with the deadline to confirm it.

-- When the seller must confirm (book a collection or choose drop-off). Same day: 2 hours after the
-- order, and no later than 2pm London time. Next day and standard: 48 hours after the order.
create function public.confirm_deadline(p_speed public.delivery_speed, p_placed_at timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case p_speed
    when 'same_day' then least(
      p_placed_at + interval '2 hours',
      ((p_placed_at at time zone 'Europe/London')::date + time '14:00') at time zone 'Europe/London'
    )
    else p_placed_at + interval '48 hours'
  end;
$$;

alter table public.orders add column confirm_by timestamptz;
update public.orders set confirm_by = public.confirm_deadline(delivery_speed, placed_at) where placed_at is not null;

-- In-app notifications. Only server functions create them; people can see and mark read their own.
create type public.notification_kind as enum ('sale');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  order_id uuid references public.orders (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- Stripe can tell RALE about a payment twice; the seller still hears about the sale once.
  constraint notifications_once unique (user_id, kind, order_id)
);

create index notifications_user on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "People see their own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People mark their own notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.notifications from anon, authenticated, service_role;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

revoke execute on function public.confirm_deadline from public, anon, authenticated;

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

-- Sellers of orders placed before this change hear about them too.
insert into public.notifications (user_id, kind, order_id, created_at)
select seller_id, 'sale', id, placed_at from public.orders where status = 'placed'
on conflict (user_id, kind, order_id) do nothing;
