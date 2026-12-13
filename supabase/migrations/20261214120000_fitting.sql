-- W1: the Fitting. A short style quiz; each answer is a list of the options picked, keyed by question. The app
-- holds the questions; the database checks the answers' shape and size. People read and change only their own.
-- Skipping hides the invitation on Home; the Fitting stays in Settings.
create table public.fittings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  answers jsonb not null default '{}' constraint fittings_answers_object check (jsonb_typeof(answers) = 'object'),
  finished_at timestamptz,
  skipped_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.fittings enable row level security;
create policy "People see their own Fitting" on public.fittings for select to authenticated using (user_id = (select auth.uid()));
grant select on public.fittings to authenticated;

-- Up to 60 questions, each up to 30 picks of 1 to 60 characters.
create function public.fitting_answers_valid(p_answers jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_answers) = 'object'
    and (select count(*) from jsonb_object_keys(p_answers)) <= 60
    and not exists (
      select 1 from jsonb_each(p_answers) e
      where e.key !~ '^[a-z][a-z0-9_]{0,39}$'
        or jsonb_typeof(e.value) <> 'array'
        or jsonb_array_length(e.value) > 30
        or exists (
          select 1 from jsonb_array_elements(e.value) pick
          where jsonb_typeof(pick) <> 'string' or char_length(pick #>> '{}') not between 1 and 60
        )
    );
$$;

create function public.save_fitting(p_answers jsonb, p_finished boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  if not public.fitting_answers_valid(p_answers) then
    raise exception 'Those answers don''t look right. Try again.' using errcode = '22023';
  end if;
  insert into public.fittings (user_id, answers, finished_at)
  values (v_me, p_answers, case when p_finished then now() end)
  on conflict (user_id) do update
  set answers = excluded.answers,
      finished_at = case when p_finished then now() else public.fittings.finished_at end,
      updated_at = now();
end;
$$;

create function public.skip_fitting()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  insert into public.fittings (user_id, skipped_at) values (auth.uid(), now())
  on conflict (user_id) do update set skipped_at = now(), updated_at = now();
end;
$$;

revoke execute on function public.fitting_answers_valid, public.save_fitting, public.skip_fitting from public, anon;
grant execute on function public.save_fitting, public.skip_fitting to authenticated;

-- A6: the data download includes the Fitting.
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
    'fitting', (select to_jsonb(f) - 'user_id' from public.fittings f where f.user_id = v_me)
  );
end;
$$;
