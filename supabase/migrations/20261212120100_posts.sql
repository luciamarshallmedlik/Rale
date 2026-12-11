-- P1 Post content, P2 Guides and P3 Automated checks before posting.
-- A post is images (one or more), an article (title, text, images) or a guide (title, introduction and sections
-- with linked listings). Video and audio kinds exist for later but can't be posted yet. Every post can link to
-- listings and has a caption and style tags.
--
-- Posting goes through the posts Edge Function. The app uploads photos to a private folder, then the function
-- checks the input, saves the post as "checking", and runs the automated check. A post that passes has its photos
-- copied to the public post-media bucket and is published straight away; one that fails (or can't be checked) is
-- "held" and goes to the moderation queue, where a Moderator publishes or removes it. Published posts can still be
-- reported like anything else.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.post_kind not null,
  status public.post_status not null default 'checking',
  caption text not null default '' constraint posts_caption_length check (char_length(caption) <= 2200),
  title text constraint posts_title_length check (char_length(title) between 1 and 150),
  body text constraint posts_body_length check (char_length(body) between 1 and 20000),
  style_tags text[] not null default '{}' constraint posts_style_tags check (cardinality(style_tags) <= 10),
  -- Why the automated check held it. Only the team sees this.
  check_note text,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  removed_at timestamptz,
  constraint posts_article_complete check (kind <> 'article' or (title is not null and body is not null)),
  constraint posts_guide_complete check (kind <> 'guide' or title is not null)
);

create index posts_published on public.posts (published_at desc) where status = 'published' and removed_at is null;
create index posts_author on public.posts (author_id, created_at desc);

-- Photos in order. The same path is used in post-uploads (before publishing) and post-media (once published).
create table public.post_media (
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null constraint post_media_position check (position between 0 and 9),
  path text not null,
  primary key (post_id, position)
);

create table public.guide_sections (
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null constraint guide_sections_position check (position between 0 and 11),
  heading text not null constraint guide_sections_heading check (char_length(heading) between 1 and 120),
  body text not null default '' constraint guide_sections_body check (char_length(body) <= 5000),
  primary key (post_id, position)
);

-- Linked listings. For a guide, section says which section they sit in.
create table public.post_listings (
  post_id uuid not null references public.posts (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  section smallint,
  position smallint not null constraint post_listings_position check (position between 0 and 59),
  primary key (post_id, listing_id)
);

alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.guide_sections enable row level security;
alter table public.post_listings enable row level security;

-- Like listings: published, not removed, from an account that isn't suspended and hasn't blocked me. Authors
-- always see their own posts, including ones being checked or held.
create policy "Published posts are public; authors see their own"
  on public.posts for select to anon, authenticated
  using (
    author_id = (select auth.uid())
    or (
      status = 'published'
      and removed_at is null
      and exists (select 1 from public.profiles p where p.id = author_id and not p.is_suspended and p.deleted_at is null)
      and not public.is_blocked_by(author_id)
    )
  );

create policy "Authors delete their own posts"
  on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "Post photos follow the post" on public.post_media for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "Guide sections follow the post" on public.guide_sections for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "Linked listings follow the post" on public.post_listings for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

grant select on public.posts, public.post_media, public.guide_sections, public.post_listings to anon, authenticated;
grant delete on public.posts to authenticated;
revoke all on public.posts, public.post_media, public.guide_sections, public.post_listings from service_role;
grant select on public.post_media to service_role;

-- Uploads are private to their author until the post is published.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-uploads', 'post-uploads', false, 5242880, array['image/jpeg']);

create policy "People upload post photos to their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "People see their own post uploads"
  on storage.objects for select to authenticated
  using (bucket_id = 'post-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Published photos. Only the posts function writes here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 5242880, array['image/jpeg']);

-- Reports can be about posts, and the automated check files reports with no reporter.
alter table public.reports
  alter column reporter_id drop not null,
  add column post_id uuid references public.posts (id) on delete cascade,
  drop constraint reports_one_target,
  add constraint reports_one_target check (num_nonnulls(message_id, listing_id, profile_id, post_id) = 1),
  add constraint reports_post_once unique (reporter_id, post_id);

alter table public.notifications add column post_id uuid references public.posts (id) on delete cascade;

-- Saves a checked post. p_post holds kind, caption, title, body, style_tags, photo paths, listing ids and, for a
-- guide, sections ({heading, body, listing_ids}). The posts function has already checked the shape; this checks
-- what only the database can: the photos are the author's, and the linked listings are for sale or sold.
create function public.create_post(p_author_id uuid, p_post jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_kind public.post_kind := (p_post->>'kind')::public.post_kind;
  v_paths text[] := array(select jsonb_array_elements_text(coalesce(p_post->'photo_paths', '[]')));
  v_listing_ids uuid[];
  v_section jsonb;
  v_index integer := 0;
begin
  if v_kind not in ('images', 'article', 'guide') then
    raise exception 'Video and audio posts are coming soon.' using errcode = '22023';
  end if;
  if v_kind = 'images' and cardinality(v_paths) = 0 then
    raise exception 'Add at least one photo.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_paths) path where path not like p_author_id::text || '/%') then
    raise exception 'Those photos aren''t yours.' using errcode = '42501';
  end if;
  if (select is_suspended from public.profiles where id = p_author_id) then
    raise exception 'Your account is suspended, so you can''t post.' using errcode = '42501';
  end if;

  insert into public.posts (author_id, kind, caption, title, body, style_tags)
  values (
    p_author_id, v_kind, coalesce(btrim(p_post->>'caption'), ''), nullif(btrim(p_post->>'title'), ''), nullif(btrim(p_post->>'body'), ''),
    array(select distinct btrim(t) from jsonb_array_elements_text(coalesce(p_post->'style_tags', '[]')) t where btrim(t) <> '')
  )
  returning id into v_post_id;

  insert into public.post_media (post_id, position, path)
  select v_post_id, ordinality - 1, path from unnest(v_paths) with ordinality as x(path, ordinality);

  -- Listings outside a guide's sections.
  v_listing_ids := array(select (jsonb_array_elements_text(coalesce(p_post->'listing_ids', '[]')))::uuid);
  insert into public.post_listings (post_id, listing_id, section, position)
  select v_post_id, id, null, ordinality - 1 from unnest(v_listing_ids) with ordinality as x(id, ordinality)
  on conflict do nothing;

  for v_section in select * from jsonb_array_elements(coalesce(p_post->'sections', '[]')) loop
    insert into public.guide_sections (post_id, position, heading, body)
    values (v_post_id, v_index, btrim(v_section->>'heading'), coalesce(btrim(v_section->>'body'), ''));
    insert into public.post_listings (post_id, listing_id, section, position)
    select v_post_id, (id)::uuid, v_index, (select count(*) from public.post_listings where post_id = v_post_id) + ordinality - 1
    from jsonb_array_elements_text(coalesce(v_section->'listing_ids', '[]')) with ordinality as x(id, ordinality)
    on conflict do nothing;
    v_index := v_index + 1;
  end loop;

  if exists (
    select 1 from public.post_listings pl join public.listings l on l.id = pl.listing_id
    where pl.post_id = v_post_id and (l.status not in ('live', 'sold') or l.removed_at is not null)
  ) then
    raise exception 'Link only listings that are for sale or sold.' using errcode = '22023';
  end if;
  if v_kind = 'guide' and v_index = 0 then
    raise exception 'Add at least one section to your guide.' using errcode = '22023';
  end if;
  return v_post_id;
end;
$$;

-- The automated check passed (or a Moderator approved it): publish, and tell the author's followers.
create function public.publish_post(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.posts;
begin
  update public.posts set status = 'published', published_at = now(), check_note = null
  where id = p_post_id and status in ('checking', 'held') and removed_at is null
  returning * into v_post;
  if not found then
    return false;
  end if;
  insert into public.notifications (user_id, kind, actor_id, post_id)
  select f.follower_id, 'followed_post', v_post.author_id, v_post.id from public.follows f where f.followed_id = v_post.author_id;
  return true;
end;
$$;

-- The automated check failed or couldn't run: hold the post and put it in the moderation queue.
create function public.hold_post(p_post_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.posts set status = 'held', check_note = left(p_note, 1000) where id = p_post_id and status = 'checking';
  if found then
    insert into public.reports (reporter_id, post_id, reason, detail) values (null, p_post_id, 'failed_automated_check', left(p_note, 500));
  end if;
end;
$$;

-- T2: a Moderator decides a held post. Approving publishes it (the posts function copies the photos first);
-- removing keeps it hidden for good. The author is told either way.
create function public.review_held_post(p_report_id uuid, p_moderator_id uuid, p_approve boolean, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
  v_post public.posts;
begin
  if public.team_role_of(p_moderator_id) is null then
    raise exception 'Only the team can review posts.' using errcode = '42501';
  end if;
  select * into v_report from public.reports where id = p_report_id and status = 'open' and reason = 'failed_automated_check' for update;
  if not found then
    raise exception 'That post has already been reviewed.' using errcode = '22023';
  end if;
  select * into v_post from public.posts where id = v_report.post_id;
  perform public.log_admin_action_by(p_moderator_id, case when p_approve then 'approve_post' else 'remove_post' end, 'post',
    v_post.id::text, p_reason, jsonb_build_object('report_id', v_report.id, 'check_note', v_post.check_note));
  if p_approve then
    perform public.publish_post(v_post.id);
    insert into public.notifications (user_id, kind, post_id, note) values (v_post.author_id, 'post_published', v_post.id, btrim(p_reason));
  else
    update public.posts set removed_at = now() where id = v_post.id;
    insert into public.notifications (user_id, kind, post_id, note) values (v_post.author_id, 'post_removed', v_post.id, btrim(p_reason));
  end if;
  update public.reports set status = case when p_approve then 'dismissed' else 'actioned' end, decided_by = p_moderator_id, decided_at = now()
  where id = v_report.id;
  return v_post.id;
end;
$$;

-- People can report posts too.
create or replace function public.report_content(p_kind text, p_target_id uuid, p_reason public.report_reason, p_detail text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  if p_reason = 'failed_automated_check' then
    raise exception 'Choose a reason.' using errcode = '22023';
  end if;
  if p_kind = 'listing' then
    select seller_id into v_owner from public.listings where id = p_target_id and status in ('live', 'sold');
  elsif p_kind = 'profile' then
    select id into v_owner from public.profiles where id = p_target_id and deleted_at is null;
  elsif p_kind = 'post' then
    select author_id into v_owner from public.posts where id = p_target_id and status = 'published' and removed_at is null;
  end if;
  if v_owner is null or v_owner = auth.uid() then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if char_length(coalesce(p_detail, '')) > 500 then
    raise exception 'Keep the detail to 500 characters.' using errcode = '22023';
  end if;
  insert into public.reports (reporter_id, listing_id, profile_id, post_id, reason, detail)
  values (auth.uid(), case when p_kind = 'listing' then p_target_id end, case when p_kind = 'profile' then p_target_id end,
    case when p_kind = 'post' then p_target_id end, p_reason, nullif(btrim(p_detail), ''))
  on conflict do nothing;
end;
$$;

create or replace function public.report_owner(p_report public.reports)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select seller_id from public.listings where id = p_report.listing_id),
    (select sender_id from public.messages where id = p_report.message_id),
    (select author_id from public.posts where id = p_report.post_id),
    p_report.profile_id
  );
$$;

-- The queue now includes posts. Automated check reports have no reporter.
drop function public.moderation_queue();
create function public.moderation_queue()
returns table (
  report_id uuid,
  kind text,
  target_id uuid,
  summary text,
  owner_id uuid,
  owner_username text,
  reason public.report_reason,
  detail text,
  reporter_username text,
  reports_on_target integer,
  owner_suspended boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select r.id,
    case when r.listing_id is not null then 'listing' when r.message_id is not null then 'message' when r.post_id is not null then 'post' else 'profile' end,
    coalesce(r.listing_id, r.message_id, r.post_id, r.profile_id),
    coalesce(
      (select l.title || ', ' || coalesce(l.description, '') from public.listings l where l.id = r.listing_id),
      (select m.body from public.messages m where m.id = r.message_id),
      (select concat_ws(', ', initcap(replace(p.kind::text, '_', ' ')), p.title, nullif(p.caption, ''), left(p.body, 300)) from public.posts p where p.id = r.post_id),
      (select p.display_name || ', ' || p.bio from public.profiles p where p.id = r.profile_id)
    ),
    o.id, o.username, r.reason, r.detail, rp.username,
    (select count(*)::integer from public.reports x
     where x.status = 'open' and (x.listing_id = r.listing_id or x.message_id = r.message_id or x.profile_id = r.profile_id or x.post_id = r.post_id)),
    o.is_suspended,
    r.created_at
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  join public.profiles o on o.id = public.report_owner(r)
  where r.status = 'open'
  order by r.created_at
  limit 100;
end;
$$;

-- Removing a reported post hides it and tells the author. Held posts are reviewed with review_held_post instead.
create or replace function public.decide_report(p_report_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
  v_owner uuid;
  v_original text;
begin
  perform public.require_team_role('moderator');
  select * into v_report from public.reports where id = p_report_id and status = 'open' for update;
  if not found then
    raise exception 'That report has already been decided.' using errcode = '22023';
  end if;
  if v_report.reason = 'failed_automated_check' then
    raise exception 'Publish or remove a held post from its review.' using errcode = '22023';
  end if;
  if p_decision not in ('dismiss', 'remove', 'warn', 'suspend') then
    raise exception 'Choose dismiss, remove, warn or suspend.' using errcode = '22023';
  end if;
  if p_decision = 'remove' and v_report.profile_id is not null then
    raise exception 'A profile can''t be removed. Warn or suspend the account instead.' using errcode = '22023';
  end if;
  v_owner := public.report_owner(v_report);
  if v_report.message_id is not null then
    select body into v_original from public.messages where id = v_report.message_id;
  end if;
  perform public.log_admin_action('report_' || p_decision,
    case when v_report.listing_id is not null then 'listing' when v_report.message_id is not null then 'message'
      when v_report.post_id is not null then 'post' else 'profile' end,
    coalesce(v_report.listing_id, v_report.message_id, v_report.post_id, v_report.profile_id)::text, p_reason,
    jsonb_build_object('report_id', v_report.id, 'owner_id', v_owner, 'original_message', v_original));

  if p_decision = 'remove' and v_report.listing_id is not null then
    update public.listings set removed_at = now() where id = v_report.listing_id;
    insert into public.notifications (user_id, kind, listing_id, note) values (v_owner, 'listing_removed', v_report.listing_id, btrim(p_reason));
  elsif p_decision = 'remove' and v_report.post_id is not null then
    update public.posts set removed_at = now() where id = v_report.post_id;
    insert into public.notifications (user_id, kind, post_id, note) values (v_owner, 'post_removed', v_report.post_id, btrim(p_reason));
  elsif p_decision = 'remove' then
    update public.messages set body = 'This message was removed by RALE.', removed_at = now() where id = v_report.message_id;
  elsif p_decision = 'warn' then
    insert into public.notifications (user_id, kind, note) values (v_owner, 'account_warning', btrim(p_reason));
  elsif p_decision = 'suspend' then
    update public.profiles set is_suspended = true where id = v_owner;
    insert into public.notifications (user_id, kind, note) values (v_owner, 'account_suspended', btrim(p_reason));
  end if;

  with decided as (
    update public.reports x
    set status = case when p_decision = 'dismiss' then 'dismissed' else 'actioned' end, decided_by = auth.uid(), decided_at = now()
    where x.status = 'open'
      and (x.id = v_report.id or x.listing_id = v_report.listing_id or x.message_id = v_report.message_id
        or x.profile_id = v_report.profile_id or x.post_id = v_report.post_id)
    returning x.id, x.reporter_id
  )
  insert into public.notifications (user_id, kind, report_id) select reporter_id, 'report_decided', id from decided where reporter_id is not null;
end;
$$;

revoke execute on function public.create_post, public.publish_post, public.hold_post, public.review_held_post, public.moderation_queue
  from public, anon, authenticated;
grant execute on function public.create_post, public.publish_post, public.hold_post, public.review_held_post to service_role;
grant execute on function public.moderation_queue to authenticated;
