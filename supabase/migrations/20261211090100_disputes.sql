-- R2 Open a dispute and R3 Seller responds. Every change goes through the disputes Edge Function, because
-- disputes hold payouts and refund money. R4 (RALE decides an escalated dispute) comes with the admin app.
-- Returning the piece (booking the courier, refunding once it's back) comes next.
insert into public.business_rules (key, value) values ('dispute_window_hours', 48), ('dispute_response_hours', 48);

create type public.dispute_reason as enum ('wrong_item', 'wrong_size', 'undisclosed_damage', 'not_authentic', 'didnt_arrive', 'other');

-- awaiting_seller: just opened. partial_offered and seller_replied: the seller answered and the buyer decides.
-- return_due: the piece goes back for a full refund (the seller agreed, or didn't answer in time).
-- partially_refunded, withdrawn: finished. escalated: waiting for RALE.
create type public.dispute_status as enum (
  'awaiting_seller', 'partial_offered', 'seller_replied', 'return_due', 'partially_refunded', 'withdrawn', 'escalated'
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id),
  buyer_id uuid not null references public.profiles (id),
  seller_id uuid not null references public.profiles (id),
  reason public.dispute_reason not null,
  description text not null constraint disputes_description_length check (char_length(description) between 10 and 2000),
  photo_paths text[] not null default '{}' constraint disputes_photo_count check (cardinality(photo_paths) <= 6),
  status public.dispute_status not null default 'awaiting_seller',
  respond_by timestamptz not null,
  -- True when the buyer won because the seller didn't answer in time.
  seller_missed boolean not null default false,
  partial_refund_pence integer constraint disputes_partial_positive check (partial_refund_pence > 0),
  seller_reply text constraint disputes_reply_length check (char_length(seller_reply) between 1 and 2000),
  seller_photo_paths text[] not null default '{}' constraint disputes_seller_photo_count check (cardinality(seller_photo_paths) <= 6),
  responded_at timestamptz,
  escalated_by uuid references public.profiles (id),
  escalated_at timestamptz,
  stripe_refund_id text unique,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create index disputes_respond_by on public.disputes (respond_by) where status = 'awaiting_seller';

alter table public.disputes enable row level security;

create policy "Buyers and sellers see their own disputes" on public.disputes for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));

revoke all on public.disputes from anon, authenticated, service_role;
grant select on public.disputes to authenticated;

-- Photos are private. Each person uploads into "<their id>/<order id>/"; both sides of a dispute can see them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dispute-photos', 'dispute-photos', false, 5242880, array['image/jpeg']);

create policy "People can upload dispute photos to their own folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'dispute-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Both sides of a dispute can see its photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'dispute-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.disputes d
        where d.order_id::text = (storage.foldername(name))[2]
          and (d.buyer_id = (select auth.uid()) or d.seller_id = (select auth.uid()))
      )
    )
  );

-- True when every path is a photo this person uploaded for this order.
create function public.own_dispute_photos(p_paths text[], p_user_id uuid, p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(bool_and(
    path like p_user_id::text || '/' || p_order_id::text || '/%'
    and exists (select 1 from storage.objects where bucket_id = 'dispute-photos' and name = path)
  ), true)
  from unnest(p_paths) as path;
$$;

-- The buyer opens a dispute within 2 days of delivery. Returns what happened.
create function public.open_dispute(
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

-- The seller accepts a return, offers a partial refund, or replies with their side, within 2 days.
create function public.respond_to_dispute(
  p_order_id uuid,
  p_seller_id uuid,
  p_action text,
  p_amount_pence integer,
  p_reply text,
  p_photo_paths text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
  v_items integer;
begin
  select * into v_dispute from public.disputes where order_id = p_order_id and seller_id = p_seller_id for update;
  if not found then
    return 'not_found';
  end if;
  if v_dispute.status <> 'awaiting_seller' or now() > v_dispute.respond_by then
    return 'not_open';
  end if;

  if p_action = 'accept_return' then
    update public.disputes set status = 'return_due', responded_at = now() where id = v_dispute.id;
    insert into public.notifications (user_id, kind, order_id) values (v_dispute.buyer_id, 'dispute_return_due', p_order_id)
    on conflict (user_id, kind, order_id) do nothing;
    return 'responded';
  end if;

  if p_action = 'partial_refund' then
    select items_pence into v_items from public.orders where id = p_order_id;
    if p_amount_pence is null or p_amount_pence < 100 or p_amount_pence >= v_items then
      return 'bad_amount';
    end if;
    update public.disputes set status = 'partial_offered', partial_refund_pence = p_amount_pence, responded_at = now()
    where id = v_dispute.id;
  elsif p_action = 'reply' then
    if char_length(btrim(coalesce(p_reply, ''))) not between 1 and 2000 then
      return 'bad_reply';
    end if;
    if cardinality(coalesce(p_photo_paths, '{}')) > 6 or not public.own_dispute_photos(coalesce(p_photo_paths, '{}'), p_seller_id, p_order_id) then
      return 'bad_photos';
    end if;
    update public.disputes
    set status = 'seller_replied', seller_reply = btrim(p_reply), seller_photo_paths = coalesce(p_photo_paths, '{}'), responded_at = now()
    where id = v_dispute.id;
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  insert into public.notifications (user_id, kind, order_id) values (v_dispute.buyer_id, 'dispute_answered', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return 'responded';
end;
$$;

-- Either side escalates once the seller has answered; the buyer can withdraw until RALE or a return is involved.
create function public.answer_dispute(p_order_id uuid, p_user_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
  v_other uuid;
begin
  select * into v_dispute from public.disputes
  where order_id = p_order_id and (buyer_id = p_user_id or seller_id = p_user_id) for update;
  if not found then
    return 'not_found';
  end if;
  v_other := case when p_user_id = v_dispute.buyer_id then v_dispute.seller_id else v_dispute.buyer_id end;

  if p_action = 'escalate' then
    if v_dispute.status not in ('partial_offered', 'seller_replied') then
      return 'not_open';
    end if;
    update public.disputes set status = 'escalated', escalated_by = p_user_id, escalated_at = now() where id = v_dispute.id;
    insert into public.notifications (user_id, kind, order_id) values (v_other, 'dispute_escalated', p_order_id)
    on conflict (user_id, kind, order_id) do nothing;
    return 'escalated';
  end if;
  if p_action = 'withdraw' then
    if p_user_id <> v_dispute.buyer_id or v_dispute.status not in ('awaiting_seller', 'partial_offered', 'seller_replied') then
      return 'not_open';
    end if;
    update public.disputes set status = 'withdrawn', closed_at = now() where id = v_dispute.id;
    insert into public.notifications (user_id, kind, order_id) values (v_dispute.seller_id, 'dispute_withdrawn', p_order_id)
    on conflict (user_id, kind, order_id) do nothing;
    return 'withdrawn';
  end if;
  raise exception 'Unknown action' using errcode = '22023';
end;
$$;

-- What to refund when the buyer accepts the seller's partial refund. Nothing when it isn't on offer.
create function public.partial_refund_to_send(p_order_id uuid, p_buyer_id uuid)
returns table (amount_pence integer, stripe_payment_intent_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.partial_refund_pence, o.stripe_payment_intent_id
  from public.disputes d
  join public.orders o on o.id = d.order_id
  where d.order_id = p_order_id and d.buyer_id = p_buyer_id and d.status = 'partial_offered';
$$;

-- Once Stripe has refunded: closes the dispute and takes the refund off the seller's payout, which is then
-- released. Safe to run twice.
create function public.mark_partial_refunded(p_order_id uuid, p_refund_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
begin
  update public.disputes set status = 'partially_refunded', stripe_refund_id = p_refund_id, closed_at = now()
  where order_id = p_order_id and status = 'partial_offered'
  returning * into v_dispute;
  if not found then
    return false;
  end if;
  update public.payouts set amount_pence = amount_pence - v_dispute.partial_refund_pence
  where order_id = p_order_id and status = 'pending';
  insert into public.notifications (user_id, kind, order_id)
  values (v_dispute.buyer_id, 'dispute_refunded', p_order_id), (v_dispute.seller_id, 'dispute_refunded', p_order_id)
  on conflict (user_id, kind, order_id) do nothing;
  return true;
end;
$$;

-- R3: a seller who doesn't answer within 2 days loses, and the buyer can return the piece for a full refund.
create function public.lapse_dispute_responses()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with lapsed as (
    update public.disputes set status = 'return_due', seller_missed = true
    where status = 'awaiting_seller' and respond_by < now()
    returning order_id, buyer_id, seller_id
  ), told as (
    insert into public.notifications (user_id, kind, order_id)
    select buyer_id, 'dispute_return_due'::public.notification_kind, order_id from lapsed
    union all
    select seller_id, 'dispute_return_due'::public.notification_kind, order_id from lapsed
    on conflict (user_id, kind, order_id) do nothing
  )
  select count(*) into v_count from lapsed;
  return v_count;
end;
$$;

-- C4 with R2: a payout waits while its order has a dispute that isn't settled.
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
  order by p.release_at
  limit 50;
$$;

revoke execute on function public.own_dispute_photos, public.open_dispute, public.respond_to_dispute, public.answer_dispute,
  public.partial_refund_to_send, public.mark_partial_refunded, public.lapse_dispute_responses from public, anon, authenticated;
grant execute on function public.open_dispute, public.respond_to_dispute, public.answer_dispute,
  public.partial_refund_to_send, public.mark_partial_refunded, public.lapse_dispute_responses to service_role;
