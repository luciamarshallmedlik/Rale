-- R4 Escalate to RALE: an Admin decides an escalated dispute. The decision is one of full refund (the price and
-- postage, never the buyer protection fee; the seller pays the postage from their next payouts), partial refund (up
-- to the item price, taken off the payout), return required (the usual dispute return), or claim rejected (the
-- payout is released). Both sides are told, with the reason. Refunds are sent to Stripe by the admin-disputes
-- function before the decision is recorded.
alter table public.disputes
  add column decision text constraint disputes_decision check (decision in ('full_refund', 'partial_refund', 'return_required', 'rejected')),
  add column decision_reason text,
  add column decided_by uuid references public.profiles (id),
  add column decided_at timestamptz;

-- Logs an admin action for a team member acting through a server function, where there's no signed in user.
create function public.log_admin_action_by(p_actor_id uuid, p_action text, p_target_kind text, p_target_id text, p_reason text, p_details jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason.' using errcode = '22023';
  end if;
  insert into public.admin_actions (actor_id, action, target_kind, target_id, reason, details)
  values (p_actor_id, p_action, p_target_kind, p_target_id, btrim(p_reason), p_details);
end;
$$;

create function public.team_role_of(p_user_id uuid)
returns public.team_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.team_members where user_id = p_user_id;
$$;

-- Escalated disputes for the admin app, oldest first, with both sides' accounts.
create function public.escalated_disputes()
returns table (
  order_id uuid,
  order_number text,
  buyer_username text,
  seller_username text,
  reason public.dispute_reason,
  description text,
  photo_paths text[],
  seller_reply text,
  seller_photo_paths text[],
  partial_refund_pence integer,
  items_pence integer,
  postage_pence integer,
  titles text[],
  escalated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('admin');
  return query
  select d.order_id, o.order_number, b.username, s.username, d.reason, d.description, d.photo_paths, d.seller_reply,
    d.seller_photo_paths, d.partial_refund_pence, o.items_pence, o.postage_pence,
    (select array_agg(i.title order by i.title) from public.order_items i where i.order_id = o.id),
    d.escalated_at
  from public.disputes d
  join public.orders o on o.id = d.order_id
  join public.profiles b on b.id = d.buyer_id
  join public.profiles s on s.id = d.seller_id
  where d.status = 'escalated'
  order by d.escalated_at;
end;
$$;

-- Checks a decision and says how much to refund, if anything: null for a return or a rejection.
create function public.dispute_decision_refund(p_order_id uuid, p_decision text, p_amount_pence integer)
returns table (refund_pence integer, stripe_payment_intent_id text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select o.* into v_order from public.orders o join public.disputes d on d.order_id = o.id
  where o.id = p_order_id and d.status = 'escalated';
  if not found then
    raise exception 'That dispute isn''t waiting for a decision.' using errcode = '22023';
  end if;
  if p_decision = 'full_refund' then
    return query select v_order.items_pence + v_order.postage_pence, v_order.stripe_payment_intent_id;
  elsif p_decision = 'partial_refund' then
    if p_amount_pence is null or p_amount_pence < 1 or p_amount_pence > v_order.items_pence then
      raise exception 'A partial refund is between 1p and the item price.' using errcode = '22023';
    end if;
    return query select p_amount_pence, v_order.stripe_payment_intent_id;
  elsif p_decision in ('return_required', 'rejected') then
    return query select null::integer, v_order.stripe_payment_intent_id;
  else
    raise exception 'Choose full refund, partial refund, return required or rejected.' using errcode = '22023';
  end if;
end;
$$;

-- Records an Admin's decision once any refund has gone through. Safe to run twice: only an escalated dispute changes.
create function public.record_dispute_decision(
  p_order_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_amount_pence integer,
  p_reason text,
  p_refund_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispute public.disputes;
  v_order public.orders;
begin
  if public.team_role_of(p_admin_id) is distinct from 'admin' then
    raise exception 'Only Admins decide disputes.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason.' using errcode = '22023';
  end if;
  select * into v_order from public.orders where id = p_order_id;
  update public.disputes
  set status = case p_decision
        when 'full_refund' then 'refunded'
        when 'partial_refund' then 'partially_refunded'
        when 'return_required' then 'return_due'
        else 'rejected' end::public.dispute_status,
      decision = p_decision, decision_reason = btrim(p_reason), decided_by = p_admin_id, decided_at = now(),
      partial_refund_pence = case when p_decision = 'partial_refund' then p_amount_pence else partial_refund_pence end,
      stripe_refund_id = coalesce(p_refund_id, stripe_refund_id),
      closed_at = case when p_decision = 'return_required' then null else now() end
  where order_id = p_order_id and status = 'escalated'
  returning * into v_dispute;
  if not found then
    return false;
  end if;

  if p_decision = 'full_refund' then
    update public.payouts set status = 'cancelled' where order_id = p_order_id and status = 'pending';
    insert into public.seller_charges (seller_id, order_id, reason, amount_pence, remaining_pence)
    select v_order.seller_id, v_order.id, 'dispute_postage', v_order.postage_pence, v_order.postage_pence
    where v_order.postage_pence > 0
    on conflict (order_id, reason) do nothing;
  elsif p_decision = 'partial_refund' then
    update public.payouts
    set status = case when amount_pence <= p_amount_pence then 'cancelled'::public.payout_status else status end,
        amount_pence = case when amount_pence > p_amount_pence then amount_pence - p_amount_pence else amount_pence end
    where order_id = p_order_id and status = 'pending';
  end if;

  perform public.log_admin_action_by(p_admin_id, 'decide_dispute', 'order', p_order_id::text, p_reason,
    jsonb_build_object('decision', p_decision, 'refund_pence', p_amount_pence, 'stripe_refund_id', p_refund_id));
  insert into public.notifications (user_id, kind, order_id, note)
  values (v_dispute.buyer_id, 'dispute_decided', p_order_id, btrim(p_reason)), (v_dispute.seller_id, 'dispute_decided', p_order_id, btrim(p_reason))
  on conflict (user_id, kind, order_id) do nothing;
  return true;
end;
$$;

-- Claim rejected: the seller's payout is released.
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
      where d.order_id = p.order_id and d.status not in ('partially_refunded', 'withdrawn', 'return_not_booked', 'rejected')
    )
    and not exists (select 1 from public.change_of_mind_returns c where c.order_id = p.order_id and c.status = 'requested')
    and (
      exists (select 1 from public.seller_tax_details t where t.seller_id = p.seller_id)
      or not exists (select 1 from public.seller_tax_prompts tp where tp.seller_id = p.seller_id and tp.payouts_held)
    )
  order by p.release_at
  limit 50;
$$;

revoke execute on function public.log_admin_action_by, public.team_role_of, public.escalated_disputes, public.dispute_decision_refund,
  public.record_dispute_decision from public, anon, authenticated;
grant execute on function public.escalated_disputes to authenticated;
grant execute on function public.team_role_of, public.dispute_decision_refund, public.record_dispute_decision to service_role;
