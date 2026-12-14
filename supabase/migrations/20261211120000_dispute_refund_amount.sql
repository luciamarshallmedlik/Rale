-- Dispute refunds: after a dispute return the buyer gets the item price and the original postage back. The
-- buyer protection fee (5% + 70p) is never refunded and stays with RALE. The seller isn't paid for the piece
-- and is charged the original postage, which comes off their next payouts.

-- Amounts a seller owes RALE, taken off their next payouts until paid. Sellers see their own.
create table public.seller_charges (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id),
  order_id uuid not null references public.orders (id),
  reason text not null constraint seller_charges_reason check (reason in ('dispute_postage')),
  amount_pence integer not null constraint seller_charges_amount_positive check (amount_pence > 0),
  remaining_pence integer not null constraint seller_charges_remaining check (remaining_pence between 0 and amount_pence),
  created_at timestamptz not null default now(),
  constraint seller_charges_once unique (order_id, reason)
);

create index seller_charges_outstanding on public.seller_charges (seller_id, created_at) where remaining_pence > 0;

alter table public.seller_charges enable row level security;

create policy "Sellers see what they owe" on public.seller_charges for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.seller_charges from anon, authenticated, service_role;
grant select on public.seller_charges to authenticated;

-- How much was taken off a payout for what the seller owed, so they can see why it's smaller.
alter table public.payouts add column deducted_pence integer not null default 0 constraint payouts_deducted_not_negative check (deducted_pence >= 0);

-- Returns delivered back to the seller whose buyer hasn't been refunded yet, with the amount to refund:
-- the price and original postage for a dispute, the worked out amount for a change of mind.
drop function public.returns_to_refund();
create function public.returns_to_refund()
returns table (order_id uuid, stripe_payment_intent_id text, amount_pence integer, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.order_id, o.stripe_payment_intent_id,
    case when d.status = 'return_due' then o.items_pence + o.postage_pence else c.refund_pence end,
    case when d.status = 'return_due' then 'dispute_return' else 'change_of_mind_return' end
  from public.return_shipments r
  join public.orders o on o.id = r.order_id
  left join public.disputes d on d.order_id = r.order_id
  left join public.change_of_mind_returns c on c.order_id = r.order_id
  where r.delivered_at is not null and (d.status = 'return_due' or c.status = 'requested')
  order by r.delivered_at
  limit 50;
$$;

-- Once Stripe has refunded the buyer: closes the dispute or change of mind return. A dispute return cancels
-- the seller's payout and charges them the original postage; a change of mind return takes the returned
-- pieces off the payout. Safe to run twice.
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
    -- The buyer got the original postage back; the seller pays it from their next payouts.
    insert into public.seller_charges (seller_id, order_id, reason, amount_pence, remaining_pence)
    select o.seller_id, o.id, 'dispute_postage', o.postage_pence, o.postage_pence
    from public.orders o where o.id = p_order_id and o.postage_pence > 0
    on conflict (order_id, reason) do nothing;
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

-- Takes what sellers owe off payouts that are ready to send, oldest charge first. A payout that's used up
-- entirely is cancelled. Run by the deadline job just before payouts go. Safe to run twice.
create function public.settle_seller_charges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout record;
  v_charge public.seller_charges;
  v_take integer;
  v_left integer;
  v_settled integer := 0;
begin
  for v_payout in
    select t.payout_id, t.amount_pence from public.payouts_to_send() t
    join public.payouts p on p.id = t.payout_id
    where exists (select 1 from public.seller_charges c where c.seller_id = p.seller_id and c.remaining_pence > 0)
  loop
    v_left := v_payout.amount_pence;
    for v_charge in
      select c.* from public.seller_charges c
      join public.payouts p on p.seller_id = c.seller_id
      where p.id = v_payout.payout_id and c.remaining_pence > 0
      order by c.created_at
      for update of c
    loop
      exit when v_left = 0;
      v_take := least(v_left, v_charge.remaining_pence);
      update public.seller_charges set remaining_pence = remaining_pence - v_take where id = v_charge.id;
      v_left := v_left - v_take;
      v_settled := v_settled + v_take;
    end loop;
    update public.payouts
    set deducted_pence = deducted_pence + (v_payout.amount_pence - v_left),
        amount_pence = case when v_left > 0 then v_left else amount_pence end,
        status = case when v_left > 0 then status else 'cancelled'::public.payout_status end
    where id = v_payout.payout_id;
  end loop;
  return v_settled;
end;
$$;

revoke execute on function public.returns_to_refund, public.settle_seller_charges from public, anon, authenticated;
grant execute on function public.returns_to_refund, public.settle_seller_charges to service_role;
