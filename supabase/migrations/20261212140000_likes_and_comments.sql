-- P5 Like, comment and save (saving is P6). Anyone can like a post they can see, and comment or reply (one level
-- of replies). People delete their own comments; post authors delete any comment on their posts. Someone the author
-- has blocked can't like or comment (A7). Authors hear about likes and comments, and commenters about replies, but
-- never about their own actions, and a like is only announced once per person per post. Comments can be reported.
create table public.post_likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index post_likes_post on public.post_likes (post_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null constraint comments_body_length check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);

create index comments_post on public.comments (post_id, created_at);

alter table public.post_likes enable row level security;
alter table public.comments enable row level security;

-- The posts policy already hides posts that aren't published or are from blocked or suspended people.
create policy "Likes on visible posts are public" on public.post_likes for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create policy "People like visible posts as themselves" on public.post_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and p.removed_at is null and not public.is_blocked_by(p.author_id))
  );

create policy "People unlike as themselves" on public.post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Comments on visible posts are public" on public.comments for select to anon, authenticated
  using (
    removed_at is null
    and exists (select 1 from public.posts p where p.id = post_id)
    and exists (select 1 from public.profiles a where a.id = author_id and not a.is_suspended and a.deleted_at is null)
    and not public.is_blocked_by(author_id)
  );

create policy "People comment on visible posts as themselves" on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and p.removed_at is null and not public.is_blocked_by(p.author_id))
    and (parent_id is null or exists (select 1 from public.comments c where c.id = comments.parent_id and c.post_id = comments.post_id and c.parent_id is null))
    and not exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_suspended)
  );

create policy "Commenters and post authors delete comments" on public.comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

grant select on public.post_likes, public.comments to anon, authenticated;
grant insert (user_id, post_id), delete on public.post_likes to authenticated;
grant insert (post_id, author_id, parent_id, body), delete on public.comments to authenticated;

-- Like and comment counts for a set of posts, and whether I liked each one.
create function public.post_counts(p_post_ids uuid[])
returns table (post_id uuid, likes integer, comments integer, liked_by_me boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id,
    (select count(*)::integer from public.post_likes l where l.post_id = p.id),
    (select count(*)::integer from public.comments c where c.post_id = p.id),
    exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = (select auth.uid()))
  from public.posts p
  where p.id = any (p_post_ids);
$$;

grant execute on function public.post_counts to anon, authenticated;

create function public.notify_post_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid := (select author_id from public.posts where id = new.post_id);
begin
  if v_author <> new.user_id and not exists (
    select 1 from public.notifications where user_id = v_author and kind = 'post_liked' and post_id = new.post_id and actor_id = new.user_id
  ) then
    insert into public.notifications (user_id, kind, post_id, actor_id) values (v_author, 'post_liked', new.post_id, new.user_id);
  end if;
  return null;
end;
$$;

create trigger post_likes_notify after insert on public.post_likes
  for each row execute function public.notify_post_like();

create function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_author uuid := (select author_id from public.posts where id = new.post_id);
  v_parent_author uuid := (select author_id from public.comments where id = new.parent_id);
begin
  if v_parent_author is not null and v_parent_author <> new.author_id then
    insert into public.notifications (user_id, kind, post_id, actor_id) values (v_parent_author, 'comment_replied', new.post_id, new.author_id);
  end if;
  if v_post_author <> new.author_id and v_post_author is distinct from v_parent_author then
    insert into public.notifications (user_id, kind, post_id, actor_id) values (v_post_author, 'post_commented', new.post_id, new.author_id);
  end if;
  return null;
end;
$$;

create trigger comments_notify after insert on public.comments
  for each row execute function public.notify_comment();

-- Reports can be about comments.
alter table public.reports
  add column comment_id uuid references public.comments (id) on delete cascade,
  drop constraint reports_one_target,
  add constraint reports_one_target check (num_nonnulls(message_id, listing_id, profile_id, post_id, comment_id) = 1),
  add constraint reports_comment_once unique (reporter_id, comment_id);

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
  elsif p_kind = 'comment' then
    select author_id into v_owner from public.comments where id = p_target_id and removed_at is null;
  end if;
  if v_owner is null or v_owner = auth.uid() then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if char_length(coalesce(p_detail, '')) > 500 then
    raise exception 'Keep the detail to 500 characters.' using errcode = '22023';
  end if;
  insert into public.reports (reporter_id, listing_id, profile_id, post_id, comment_id, reason, detail)
  values (auth.uid(), case when p_kind = 'listing' then p_target_id end, case when p_kind = 'profile' then p_target_id end,
    case when p_kind = 'post' then p_target_id end, case when p_kind = 'comment' then p_target_id end, p_reason, nullif(btrim(p_detail), ''))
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
    (select author_id from public.comments where id = p_report.comment_id),
    p_report.profile_id
  );
$$;

create or replace function public.moderation_queue()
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
    case when r.listing_id is not null then 'listing' when r.message_id is not null then 'message' when r.post_id is not null then 'post'
      when r.comment_id is not null then 'comment' else 'profile' end,
    coalesce(r.listing_id, r.message_id, r.post_id, r.comment_id, r.profile_id),
    coalesce(
      (select l.title || ', ' || coalesce(l.description, '') from public.listings l where l.id = r.listing_id),
      (select m.body from public.messages m where m.id = r.message_id),
      (select concat_ws(', ', initcap(replace(p.kind::text, '_', ' ')), p.title, nullif(p.caption, ''), left(p.body, 300)) from public.posts p where p.id = r.post_id),
      (select c.body from public.comments c where c.id = r.comment_id),
      (select p.display_name || ', ' || p.bio from public.profiles p where p.id = r.profile_id)
    ),
    o.id, o.username, r.reason, r.detail, rp.username,
    (select count(*)::integer from public.reports x
     where x.status = 'open' and (x.listing_id = r.listing_id or x.message_id = r.message_id or x.profile_id = r.profile_id
       or x.post_id = r.post_id or x.comment_id = r.comment_id)),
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
  elsif v_report.comment_id is not null then
    select body into v_original from public.comments where id = v_report.comment_id;
  end if;
  perform public.log_admin_action('report_' || p_decision,
    case when v_report.listing_id is not null then 'listing' when v_report.message_id is not null then 'message'
      when v_report.post_id is not null then 'post' when v_report.comment_id is not null then 'comment' else 'profile' end,
    coalesce(v_report.listing_id, v_report.message_id, v_report.post_id, v_report.comment_id, v_report.profile_id)::text, p_reason,
    jsonb_build_object('report_id', v_report.id, 'owner_id', v_owner, 'original_message', v_original));

  if p_decision = 'remove' and v_report.listing_id is not null then
    update public.listings set removed_at = now() where id = v_report.listing_id;
    insert into public.notifications (user_id, kind, listing_id, note) values (v_owner, 'listing_removed', v_report.listing_id, btrim(p_reason));
  elsif p_decision = 'remove' and v_report.post_id is not null then
    update public.posts set removed_at = now() where id = v_report.post_id;
    insert into public.notifications (user_id, kind, post_id, note) values (v_owner, 'post_removed', v_report.post_id, btrim(p_reason));
  elsif p_decision = 'remove' and v_report.comment_id is not null then
    update public.comments set removed_at = now() where id = v_report.comment_id;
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
        or x.profile_id = v_report.profile_id or x.post_id = v_report.post_id or x.comment_id = v_report.comment_id)
    returning x.id, x.reporter_id
  )
  insert into public.notifications (user_id, kind, report_id) select reporter_id, 'report_decided', id from decided where reporter_id is not null;
end;
$$;

revoke execute on function public.notify_post_like, public.notify_comment from public, anon, authenticated;
