-- A5 Delete my account. Orders, payments, payouts, disputes and tax details are kept as the law requires, so the
-- profile row stays as "Deleted account" with nothing personal left on it. Everything else personal is removed.
-- The delete-account function also removes their photos and closes their login.
alter table public.profiles add column deleted_at timestamptz;

-- What has to finish before an account can go: open_order, open_dispute, open_return, unpaid_payout, money_owed.
create function public.account_deletion_blockers(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when exists (
      select 1 from public.orders o
      left join public.shipments s on s.order_id = o.id
      where (o.buyer_id = p_user_id or o.seller_id = p_user_id)
        and (o.status in ('awaiting_payment', 'requested', 'accepted') or (o.status = 'placed' and s.delivered_at is null))
    ) then 'open_order' end,
    case when exists (
      select 1 from public.disputes d
      where (d.buyer_id = p_user_id or d.seller_id = p_user_id)
        and d.status in ('awaiting_seller', 'partial_offered', 'seller_replied', 'return_due', 'escalated')
    ) then 'open_dispute' end,
    case when exists (
      select 1 from public.change_of_mind_returns c
      where (c.buyer_id = p_user_id or c.seller_id = p_user_id) and c.status = 'requested'
    ) then 'open_return' end,
    case when exists (select 1 from public.payouts where seller_id = p_user_id and status = 'pending') then 'unpaid_payout' end,
    case when exists (select 1 from public.seller_charges where seller_id = p_user_id and remaining_pence > 0) then 'money_owed' end
  ], null);
$$;

create function public.my_account_deletion_blockers()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select public.account_deletion_blockers(auth.uid());
$$;

-- Removes everything personal for an account with nothing left to finish. Returns false, changing nothing, if
-- something is still open. Safe to run twice.
create function public.delete_account_data(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(public.account_deletion_blockers(p_user_id)) > 0 then
    return false;
  end if;

  delete from public.listing_transcripts t using public.listings l where l.id = t.listing_id and l.seller_id = p_user_id;
  delete from public.listing_offer_floors f using public.listings l where l.id = f.listing_id and l.seller_id = p_user_id;
  update public.listings
  set status = 'deleted', front_photo_path = null, back_photo_path = null, description = ''
  where seller_id = p_user_id;

  delete from public.saved_listings where user_id = p_user_id;
  delete from public.bag_items where user_id = p_user_id;
  delete from public.occasions where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;
  delete from public.offers where buyer_id = p_user_id or seller_id = p_user_id;
  delete from public.blocks where blocker_id = p_user_id or blocked_id = p_user_id;
  delete from public.listing_views where viewer_id = p_user_id;
  delete from public.reports where reporter_id = p_user_id;
  delete from public.seller_settings where seller_id = p_user_id;
  delete from public.seller_misses where seller_id = p_user_id;
  -- Questions about a listing go; conversations about an order stay with the order.
  delete from public.conversations where (buyer_id = p_user_id or seller_id = p_user_id) and order_id is null;
  -- Date of birth stays only when HMRC has to be told about them.
  delete from public.account_details a
  where a.user_id = p_user_id and not exists (select 1 from public.seller_tax_details t where t.seller_id = p_user_id);

  update public.profiles
  set username = 'deleted_' || left(replace(id::text, '-', ''), 12),
      display_name = 'Deleted account',
      bio = '',
      style_tags = '{}',
      avatar_path = null,
      is_suspended = true,
      deleted_at = coalesce(deleted_at, now())
  where id = p_user_id;
  return true;
end;
$$;

revoke execute on function public.account_deletion_blockers, public.my_account_deletion_blockers, public.delete_account_data
  from public, anon, authenticated;
grant execute on function public.my_account_deletion_blockers to authenticated;
grant execute on function public.account_deletion_blockers, public.delete_account_data to service_role;
