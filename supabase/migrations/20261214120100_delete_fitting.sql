-- A5 covers M3: deleting an account removes the Fitting.
create or replace function public.delete_account_data(p_user_id uuid)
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

  -- M2: posts (with their photos' records, sections, links, likes, comments and saves), follows, likes, comments,
  -- References, skips, and notifications about what they did.
  delete from public.posts where author_id = p_user_id;
  delete from public.comments where author_id = p_user_id;
  delete from public.post_likes where user_id = p_user_id;
  delete from public.saved_posts where user_id = p_user_id;
  delete from public.quick_skips where user_id = p_user_id;
  delete from public.fittings where user_id = p_user_id;
  delete from public.follows where follower_id = p_user_id or followed_id = p_user_id;
  delete from public.notifications where actor_id = p_user_id;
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
