-- The buyer has 10 days to book the courier once a dispute return is agreed. If they don't, the dispute
-- closes, the seller's payout is released, and both are told.
insert into public.business_rules (key, value) values ('return_booking_days', 10);

alter table public.disputes add column return_due_at timestamptz;

update public.disputes set return_due_at = coalesce(responded_at, now()) where status = 'return_due';

-- Notes when a return became due, whichever way it happened (the seller agreed, or didn't answer in time).
create function public.note_return_due()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'return_due' and old.status is distinct from 'return_due' then
    new.return_due_at := now();
  end if;
  return new;
end;
$$;

create trigger disputes_note_return_due before update of status on public.disputes
  for each row execute function public.note_return_due();

create function public.lapse_unbooked_returns()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with lapsed as (
    update public.disputes d set status = 'return_not_booked', closed_at = now()
    where d.status = 'return_due'
      and d.return_due_at < now() - make_interval(days => (select value from public.business_rules where key = 'return_booking_days'))
      and not exists (select 1 from public.return_shipments r where r.order_id = d.order_id)
    returning d.order_id, d.buyer_id, d.seller_id
  ), told as (
    insert into public.notifications (user_id, kind, order_id)
    select buyer_id, 'return_not_booked'::public.notification_kind, order_id from lapsed
    union all
    select seller_id, 'return_not_booked'::public.notification_kind, order_id from lapsed
    on conflict (user_id, kind, order_id) do nothing
  )
  select count(*) into v_count from lapsed;
  return v_count;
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
      where d.order_id = p.order_id and d.status not in ('partially_refunded', 'withdrawn', 'return_not_booked')
    )
    and not exists (select 1 from public.change_of_mind_returns c where c.order_id = p.order_id and c.status = 'requested')
  order by p.release_at
  limit 50;
$$;

revoke execute on function public.note_return_due, public.lapse_unbooked_returns from public, anon, authenticated;
grant execute on function public.lapse_unbooked_returns to service_role;
