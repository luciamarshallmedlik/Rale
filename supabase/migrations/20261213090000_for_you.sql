-- P7 Inspiration and For you. The app ranks candidates with a formula whose weights Admins change here, without an
-- app release. Candidates leave out anything with an open report, removed content, and content from suspended,
-- deleted or blocking accounts. Opening a post and leaving within a few seconds is a quick skip, which makes that
-- post's tags count less for me.
create table public.feed_weights (
  id boolean primary key default true constraint feed_weights_one_row check (id),
  taste numeric not null default 1 constraint feed_weights_taste check (taste between 0 and 100),
  following numeric not null default 3 constraint feed_weights_following check (following between 0 and 100),
  popularity numeric not null default 1 constraint feed_weights_popularity check (popularity between 0 and 100),
  recency numeric not null default 4 constraint feed_weights_recency check (recency between 0 and 100),
  skip numeric not null default 1 constraint feed_weights_skip check (skip between 0 and 100),
  recency_half_life_hours numeric not null default 72 constraint feed_weights_half_life check (recency_half_life_hours between 1 and 2000),
  updated_at timestamptz not null default now()
);

insert into public.feed_weights default values;

alter table public.feed_weights enable row level security;
create policy "Anyone can read the feed weights" on public.feed_weights for select to anon, authenticated using (true);
grant select on public.feed_weights to anon, authenticated;

create function public.set_feed_weights(
  p_taste numeric, p_following numeric, p_popularity numeric, p_recency numeric, p_skip numeric, p_half_life_hours numeric, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
begin
  perform public.require_team_role('admin');
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason for the change.' using errcode = '22023';
  end if;
  select to_jsonb(w) into v_before from public.feed_weights w;
  update public.feed_weights
  set taste = p_taste, following = p_following, popularity = p_popularity, recency = p_recency, skip = p_skip,
    recency_half_life_hours = p_half_life_hours, updated_at = now();
  perform public.log_admin_action('feed_weights_changed', 'feed_weights', 'for_you', p_reason, jsonb_build_object('before', v_before));
exception
  when check_violation then
    raise exception 'Weights must be between 0 and 100, and the half life between 1 and 2,000 hours.' using errcode = '22023';
end;
$$;

revoke execute on function public.set_feed_weights from public, anon;
grant execute on function public.set_feed_weights to authenticated;

create table public.quick_skips (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table public.quick_skips enable row level security;
create policy "People see their own skips" on public.quick_skips for select to authenticated using (user_id = (select auth.uid()));
create policy "People record their own skips" on public.quick_skips for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
grant select, insert (user_id, post_id) on public.quick_skips to authenticated;

-- The newest posts and pieces I could see, with their tags, likes this week and whether I follow the author.
create function public.feed_candidates(p_limit integer default 300)
returns table (kind text, id uuid, author_id uuid, tags text[], published_at timestamptz, likes_this_week integer, followed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  (
    select 'post', p.id, p.author_id,
      array(select lower(btrim(t)) from unnest(p.style_tags) t),
      p.published_at,
      (select count(*)::integer from public.post_likes l where l.post_id = p.id and l.created_at > now() - interval '7 days'),
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = p.author_id)
    from public.posts p
    join public.profiles a on a.id = p.author_id
    where p.status = 'published' and p.removed_at is null
      and not a.is_suspended and a.deleted_at is null
      and p.author_id is distinct from auth.uid()
      and not exists (select 1 from public.blocks b where (b.blocker_id = p.author_id and b.blocked_id = auth.uid())
        or (b.blocker_id = auth.uid() and b.blocked_id = p.author_id))
      and not exists (select 1 from public.reports r where r.post_id = p.id and r.status = 'open')
    order by p.published_at desc
    limit least(greatest(p_limit, 1), 500)
  )
  union all
  (
    select 'listing', l.id, l.seller_id,
      array_remove(array[lower(l.category), lower(l.fabric), lower(br.name)] || array(select lower(c) from unnest(l.colours) c), null),
      l.published_at,
      (select count(*)::integer from public.saved_listings s where s.listing_id = l.id and s.created_at > now() - interval '7 days'),
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followed_id = l.seller_id)
    from public.listings l
    join public.profiles s on s.id = l.seller_id
    join public.brands br on br.id = l.brand_id
    where l.status = 'live' and l.removed_at is null and not br.is_banned
      and not s.is_suspended and s.deleted_at is null
      and l.seller_id is distinct from auth.uid()
      and not exists (select 1 from public.blocks b where (b.blocker_id = l.seller_id and b.blocked_id = auth.uid())
        or (b.blocker_id = auth.uid() and b.blocked_id = l.seller_id))
      and not exists (select 1 from public.reports r where r.listing_id = l.id and r.status = 'open')
    order by l.published_at desc
    limit least(greatest(p_limit, 1), 500)
  );
$$;

revoke execute on function public.feed_candidates from public;
grant execute on function public.feed_candidates to anon, authenticated;

-- What I've shown I like, as tags: from posts I liked or saved (with my References answers), pieces I saved or
-- bought, and posts I skipped quickly.
create function public.my_taste()
returns table (tag text, signal text, n integer)
language sql
stable
security invoker
set search_path = ''
as $$
  with signals as (
    select lower(btrim(t)) as tag, 'liked' as signal
    from public.post_likes l join public.posts p on p.id = l.post_id, unnest(p.style_tags) t
    where l.user_id = auth.uid()
    union all
    select lower(btrim(t)), 'saved'
    from public.saved_posts s join public.posts p on p.id = s.post_id,
      unnest(p.style_tags || s.colours || s.textures) t
    where s.user_id = auth.uid()
    union all
    select lower(t), 'saved'
    from public.saved_listings s join public.listings l on l.id = s.listing_id join public.brands b on b.id = l.brand_id,
      unnest(array_remove(array[l.category, l.fabric, b.name] || l.colours, null)) t
    where s.user_id = auth.uid()
    union all
    select lower(t), 'bought'
    from public.orders o join public.order_items i on i.order_id = o.id join public.listings l on l.id = i.listing_id
      join public.brands b on b.id = l.brand_id,
      unnest(array_remove(array[l.category, l.fabric, b.name] || l.colours, null)) t
    where o.buyer_id = auth.uid() and o.status = 'placed'
    union all
    select lower(btrim(t)), 'skipped'
    from public.quick_skips q join public.posts p on p.id = q.post_id, unnest(p.style_tags) t
    where q.user_id = auth.uid()
  )
  select tag, signal, count(*)::integer from signals where tag <> '' group by tag, signal;
$$;

grant execute on function public.my_taste to authenticated;
