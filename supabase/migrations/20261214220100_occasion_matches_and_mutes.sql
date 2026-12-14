-- N1: notification types I've switched off in Settings → Notifications. Only social ones and occasion matches can
-- be; orders, payments, disputes and RALE's decisions always arrive. Private to me.
create table public.notification_mutes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind public.notification_kind not null constraint notification_mutes_kind check (
    kind in ('new_follower', 'followed_post', 'post_liked', 'post_commented', 'comment_replied', 'occasion_match')
  ),
  primary key (user_id, kind)
);
alter table public.notification_mutes enable row level security;
create policy "People see their own muted notifications" on public.notification_mutes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People mute their own notifications" on public.notification_mutes for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "People unmute their own notifications" on public.notification_mutes for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.notification_mutes to authenticated;
grant insert (kind) on public.notification_mutes to authenticated;

-- A muted notification is never stored, whichever part of the app makes it.
create function public.skip_muted_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.notification_mutes m where m.user_id = new.user_id and m.kind = new.kind) then
    return null;
  end if;
  return new;
end;
$$;
revoke execute on function public.skip_muted_notification from public, anon, authenticated;
create trigger notifications_skip_muted before insert on public.notifications
  for each row execute function public.skip_muted_notification();

-- Whether a listing meets an occasion's filters, the same way the Shop's search does. An occasion with no
-- filters at all matches everything, so it never counts as a match.
create function public.listing_matches_occasion(l public.listings, o public.occasions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    (o.query <> '' or o.sold_by <> 'everyone' or cardinality(o.sizes) > 0 or o.min_price_pence is not null
      or o.max_price_pence is not null or cardinality(o.colours) > 0 or cardinality(o.fabrics) > 0
      or cardinality(o.brand_ids) > 0 or cardinality(o.conditions) > 0 or cardinality(o.delivery_speeds) > 0)
    and (o.sold_by = 'everyone' or (select p.is_verified_brand from public.profiles p where p.id = l.seller_id) = (o.sold_by = 'brands'))
    and (cardinality(o.sizes) = 0 or l.size = any (o.sizes))
    and (o.min_price_pence is null or l.price_pence >= o.min_price_pence)
    and (o.max_price_pence is null or l.price_pence <= o.max_price_pence)
    and (cardinality(o.colours) = 0 or l.colours && o.colours)
    and (cardinality(o.fabrics) = 0 or exists (select 1 from unnest(o.fabrics) f where l.fabric ilike '%' || f || '%'))
    and (cardinality(o.brand_ids) = 0 or l.brand_id = any (o.brand_ids))
    and (cardinality(o.conditions) = 0 or l.condition = any (o.conditions))
    and (cardinality(o.delivery_speeds) = 0 or l.delivery_speeds && o.delivery_speeds)
    and not exists (
      select 1
      from unnest(string_to_array(lower(btrim(o.query)), ' ')) as word
      where word <> ''
        and concat_ws(' ', l.title, (select b.name from public.brands b where b.id = l.brand_id), l.category, l.fabric, array_to_string(l.colours, ' '))
          not ilike '%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    );
$$;
revoke execute on function public.listing_matches_occasion from public, anon, authenticated;

-- When a listing goes live, each person with a matching occasion is told once, naming their first matching
-- occasion. Not the seller, nobody either of them has blocked, and not for hidden sellers or banned brands.
create function public.notify_occasion_matches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'live' or old.status = 'live' or new.removed_at is not null
     or exists (select 1 from public.profiles p where p.id = new.seller_id and p.is_suspended)
     or exists (select 1 from public.brands b where b.id = new.brand_id and b.is_banned) then
    return new;
  end if;
  insert into public.notifications (user_id, kind, listing_id, note)
  select distinct on (o.user_id) o.user_id, 'occasion_match', new.id, o.name
  from public.occasions o
  join public.profiles p on p.id = o.user_id
  where o.user_id <> new.seller_id
    and p.deleted_at is null and not p.is_suspended
    and not exists (select 1 from public.blocks k where (k.blocker_id = o.user_id and k.blocked_id = new.seller_id)
                                                    or (k.blocker_id = new.seller_id and k.blocked_id = o.user_id))
    and public.listing_matches_occasion(new, o)
  order by o.user_id, o.created_at;
  return new;
end;
$$;
revoke execute on function public.notify_occasion_matches from public, anon, authenticated;
create trigger listings_notify_occasion_matches after update of status on public.listings
  for each row execute function public.notify_occasion_matches();

-- Account deletion removes muted settings, and the data download includes them.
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
  delete from public.outfits where owner_id = p_user_id;
  delete from public.notification_mutes where user_id = p_user_id;
  delete from public.wardrobe_pieces where owner_id = p_user_id;
  delete from public.style_rules where user_id = p_user_id;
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

create or replace function public.my_data_export()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'joined', u.created_at) from auth.users u where u.id = v_me),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = v_me),
    'account_details', (select to_jsonb(a) - 'user_id' from public.account_details a where a.user_id = v_me),
    'tax_details', (select to_jsonb(t) - 'seller_id' from public.seller_tax_details t where t.seller_id = v_me),
    'seller_settings', (select to_jsonb(s) - 'seller_id' from public.seller_settings s where s.seller_id = v_me),
    'payout_account', (select to_jsonb(pa) - 'seller_id' from public.payout_accounts pa where pa.seller_id = v_me),
    'listings', coalesce((select jsonb_agg(to_jsonb(l) - 'seller_id' order by l.created_at) from public.listings l where l.seller_id = v_me), '[]'),
    'saved_listings', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.saved_listings s where s.user_id = v_me), '[]'),
    'bag', coalesce((select jsonb_agg(to_jsonb(b) - 'user_id') from public.bag_items b where b.user_id = v_me), '[]'),
    'occasions', coalesce((select jsonb_agg(to_jsonb(o) - 'user_id') from public.occasions o where o.user_id = v_me), '[]'),
    'orders', coalesce((
      select jsonb_agg(
        to_jsonb(o) - 'buyer_id' - 'seller_id'
        || jsonb_build_object(
          'role', case when o.buyer_id = v_me then 'buyer' else 'seller' end,
          'buyer', (select username from public.profiles where id = o.buyer_id),
          'seller', (select username from public.profiles where id = o.seller_id),
          'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from public.order_items i where i.order_id = o.id)
        ) order by o.created_at)
      from public.orders o where v_me in (o.buyer_id, o.seller_id)
    ), '[]'),
    'payouts', coalesce((select jsonb_agg(to_jsonb(p) - 'seller_id' order by p.created_at) from public.payouts p where p.seller_id = v_me), '[]'),
    'seller_charges', coalesce((select jsonb_agg(to_jsonb(c) - 'seller_id') from public.seller_charges c where c.seller_id = v_me), '[]'),
    'offers', coalesce((
      select jsonb_agg(to_jsonb(f) - 'buyer_id' - 'seller_id' || jsonb_build_object('role', case when f.buyer_id = v_me then 'buyer' else 'seller' end))
      from public.offers f where v_me in (f.buyer_id, f.seller_id)
    ), '[]'),
    'disputes', coalesce((
      select jsonb_agg(to_jsonb(d) - 'buyer_id' - 'seller_id' || jsonb_build_object('role', case when d.buyer_id = v_me then 'buyer' else 'seller' end))
      from public.disputes d where v_me in (d.buyer_id, d.seller_id)
    ), '[]'),
    'change_of_mind_returns', coalesce((
      select jsonb_agg(to_jsonb(c)) from public.change_of_mind_returns c join public.orders o on o.id = c.order_id where v_me in (o.buyer_id, o.seller_id)
    ), '[]'),
    'conversations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'listing_id', c.listing_id,
        'order_id', c.order_id,
        'with', (select username from public.profiles where id = case when c.buyer_id = v_me then c.seller_id else c.buyer_id end),
        'messages', (
          select jsonb_agg(jsonb_build_object('from', case when m.sender_id = v_me then 'me' else 'them' end, 'body', m.body, 'sent_at', m.created_at) order by m.created_at)
          from public.messages m where m.conversation_id = c.id
        )
      ))
      from public.conversations c where v_me in (c.buyer_id, c.seller_id)
    ), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) - 'user_id' order by n.created_at) from public.notifications n where n.user_id = v_me), '[]'),
    'blocked_accounts', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'since', b.created_at))
      from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = v_me
    ), '[]'),
    'reports_made', coalesce((select jsonb_agg(to_jsonb(r) - 'reporter_id' - 'decided_by') from public.reports r where r.reporter_id = v_me), '[]'),
    'listings_viewed', coalesce((select jsonb_agg(to_jsonb(v) - 'viewer_id') from public.listing_views v where v.viewer_id = v_me), '[]'),
    'brand_verification_requests', coalesce((
      select jsonb_agg(to_jsonb(r) - 'user_id' - 'decided_by') from public.brand_verification_requests r where r.user_id = v_me
    ), '[]'),
    'trader_reviews', coalesce((select jsonb_agg(to_jsonb(t) - 'seller_id' - 'decided_by') from public.trader_reviews t where t.seller_id = v_me), '[]'),
    'posts', coalesce((
      select jsonb_agg(to_jsonb(p) - 'author_id' || jsonb_build_object(
        'photos', (select jsonb_agg(m.path order by m.position) from public.post_media m where m.post_id = p.id),
        'guide_sections', (select jsonb_agg(jsonb_build_object('heading', g.heading, 'body', g.body) order by g.position) from public.guide_sections g where g.post_id = p.id),
        'linked_listings', (select jsonb_agg(l.listing_id order by l.section nulls first, l.position) from public.post_listings l where l.post_id = p.id),
        'video_or_audio', (
          select jsonb_build_object('kind', v.kind, 'status', v.status, 'duration_seconds', v.duration_seconds,
            'stream', case when v.playback_id is not null then 'https://stream.mux.com/' || v.playback_id || '.m3u8' end)
          from public.post_videos v where v.post_id = p.id
        )
      ) order by p.created_at)
      from public.posts p where p.author_id = v_me
    ), '[]'),
    'following', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at))
      from public.follows f join public.profiles p on p.id = f.followed_id where f.follower_id = v_me
    ), '[]'),
    'followers', coalesce((
      select jsonb_agg(jsonb_build_object('username', p.username, 'since', f.created_at))
      from public.follows f join public.profiles p on p.id = f.follower_id where f.followed_id = v_me
    ), '[]'),
    'post_likes', coalesce((select jsonb_agg(to_jsonb(l) - 'user_id') from public.post_likes l where l.user_id = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c) - 'author_id' order by c.created_at) from public.comments c where c.author_id = v_me), '[]'),
    'references', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id' order by s.created_at) from public.saved_posts s where s.user_id = v_me), '[]'),
    'quick_skips', coalesce((select jsonb_agg(to_jsonb(q) - 'user_id') from public.quick_skips q where q.user_id = v_me), '[]'),
    'fitting', (select to_jsonb(f) - 'user_id' from public.fittings f where f.user_id = v_me),
    'wardrobe', coalesce((
      select jsonb_agg(to_jsonb(w) - 'owner_id' - 'ai_started_at' || jsonb_build_object('brand', (select b.name from public.brands b where b.id = w.brand_id)) order by w.created_at)
      from public.wardrobe_pieces w where w.owner_id = v_me
    ), '[]'),
    'style_rules', coalesce((
      select jsonb_agg(jsonb_build_object('category', r.category, 'rule', r.body, 'swatch', r.swatch, 'status', r.status, 'source', r.source, 'created_at', r.created_at) order by r.created_at)
      from public.style_rules r where r.user_id = v_me
    ), '[]'),
    'outfits', coalesce((
      select jsonb_agg(jsonb_build_object('created_at', o.created_at, 'pieces', (
        select jsonb_agg(jsonb_build_object('wardrobe_piece_id', i.wardrobe_piece_id, 'listing_id', i.listing_id) order by i.position)
        from public.outfit_items i where i.outfit_id = o.id
      )) order by o.created_at)
      from public.outfits o where o.owner_id = v_me
    ), '[]'),
    'muted_notifications', coalesce((select jsonb_agg(m.kind order by m.kind) from public.notification_mutes m where m.user_id = v_me), '[]')
  );
end;
$$;
