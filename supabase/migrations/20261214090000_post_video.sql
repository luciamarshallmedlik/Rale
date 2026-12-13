-- P1 video and audio posts, streamed by Mux. The posts function asks Mux for an upload address and records it
-- here; the app uploads the file straight to Mux. When Mux says the file is ready (mux-webhook), the post is
-- checked like any other (P3). A post shows "Processing" until then. Videos up to 60 seconds are shorts.
-- Mux files whose post is deleted, or that were never posted, are removed by media-cleanup.
create table public.post_videos (
  upload_id text primary key constraint post_videos_upload_id check (upload_id ~ '^[A-Za-z0-9]{1,128}$'),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null constraint post_videos_kind check (kind in ('video', 'audio')),
  status text not null default 'waiting' constraint post_videos_status check (status in ('waiting', 'ready', 'errored')),
  asset_id text,
  playback_id text,
  duration_seconds numeric,
  post_id uuid unique references public.posts (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index post_videos_unposted on public.post_videos (created_at) where post_id is null;

alter table public.post_videos enable row level security;

-- Visible with its post (the posts policy decides who sees a post), and always to its author.
create policy "Media follows its post" on public.post_videos for select to anon, authenticated
  using (author_id = (select auth.uid()) or (post_id is not null and exists (select 1 from public.posts p where p.id = post_id)));

grant select on public.post_videos to anon, authenticated;
grant select, insert, update on public.post_videos to service_role;

-- Mux files to delete. Filled when a post's media goes, emptied by media-cleanup.
create table public.mux_assets_to_delete (
  asset_id text primary key,
  queued_at timestamptz not null default now()
);

alter table public.mux_assets_to_delete enable row level security;
grant select, delete on public.mux_assets_to_delete to service_role;

create function public.queue_mux_asset_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.asset_id is not null then
    insert into public.mux_assets_to_delete (asset_id) values (old.asset_id) on conflict do nothing;
  end if;
  return null;
end;
$$;

create trigger post_videos_queue_delete after delete on public.post_videos
  for each row execute function public.queue_mux_asset_delete();

-- Uploads never posted within a day go too.
create function public.forget_unposted_media()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.post_videos where post_id is null and created_at < now() - interval '1 day' returning 1
  )
  select count(*)::integer from gone;
$$;

-- create_post now takes video and audio posts, given an upload of the right kind that's the author's and unused.
create or replace function public.create_post(p_author_id uuid, p_post jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_id uuid;
  v_kind public.post_kind := (p_post->>'kind')::public.post_kind;
  v_paths text[] := array(select jsonb_array_elements_text(coalesce(p_post->'photo_paths', '[]')));
  v_upload public.post_videos;
  v_listing_ids uuid[];
  v_section jsonb;
  v_index integer := 0;
begin
  if v_kind in ('short_video', 'long_video', 'audio') then
    select * into v_upload from public.post_videos
    where upload_id = p_post->>'upload_id' and author_id = p_author_id and post_id is null and status <> 'errored'
      and kind = case when v_kind = 'audio' then 'audio' else 'video' end
    for update;
    if not found then
      raise exception 'That upload has gone. Choose the file again.' using errcode = '22023';
    end if;
    if cardinality(v_paths) > 0 then
      raise exception 'Video and audio posts can''t have photos too.' using errcode = '22023';
    end if;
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

  insert into public.posts (author_id, kind, caption, title, body, style_tags, status)
  values (
    p_author_id, v_kind, coalesce(btrim(p_post->>'caption'), ''), nullif(btrim(p_post->>'title'), ''), nullif(btrim(p_post->>'body'), ''),
    array(select distinct btrim(t) from jsonb_array_elements_text(coalesce(p_post->'style_tags', '[]')) t where btrim(t) <> ''),
    case when v_upload.upload_id is not null and v_upload.status <> 'ready' then 'processing' else 'checking' end::public.post_status
  )
  returning id into v_post_id;

  if v_upload.upload_id is not null then
    update public.post_videos set post_id = v_post_id where upload_id = v_upload.upload_id;
    if v_upload.status = 'ready' and v_kind <> 'audio' then
      update public.posts set kind = case when v_upload.duration_seconds <= 60 then 'short_video' else 'long_video' end::public.post_kind
      where id = v_post_id;
    end if;
  end if;

  insert into public.post_media (post_id, position, path)
  select v_post_id, ordinality - 1, path from unnest(v_paths) with ordinality as x(path, ordinality);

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

-- Mux says a file is ready. Records it, sorts videos into shorts and long form, and returns the post to check if
-- one was waiting on it (null otherwise). Safe to receive twice.
create function public.media_ready(p_upload_id text, p_asset_id text, p_playback_id text, p_duration numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_media public.post_videos;
begin
  update public.post_videos
  set status = 'ready', asset_id = p_asset_id, playback_id = p_playback_id, duration_seconds = p_duration
  where upload_id = p_upload_id and status <> 'errored'
  returning * into v_media;
  if not found then
    -- An upload we no longer know about (never posted and forgotten): its file isn't wanted.
    if not exists (select 1 from public.post_videos where upload_id = p_upload_id) then
      insert into public.mux_assets_to_delete (asset_id) values (p_asset_id) on conflict do nothing;
    end if;
    return null;
  end if;
  if v_media.post_id is null then
    return null;
  end if;
  update public.posts
  set status = 'checking',
      kind = case when v_media.kind = 'audio' then 'audio' when p_duration <= 60 then 'short_video' else 'long_video' end::public.post_kind
  where id = v_media.post_id and status = 'processing';
  return case when found then v_media.post_id end;
end;
$$;

-- Mux couldn't use the file. A post waiting on it is held, so a Moderator removes it and the author is told.
create function public.media_failed(p_upload_id text, p_asset_id text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_media public.post_videos;
begin
  update public.post_videos set status = 'errored', asset_id = coalesce(asset_id, p_asset_id)
  where upload_id = p_upload_id
  returning * into v_media;
  if found and v_media.post_id is not null then
    update public.posts set status = 'checking' where id = v_media.post_id and status = 'processing';
    perform public.hold_post(v_media.post_id, 'The file couldn''t be processed: ' || coalesce(p_message, 'no reason given'));
  end if;
end;
$$;

revoke execute on function public.queue_mux_asset_delete, public.forget_unposted_media, public.media_ready, public.media_failed
  from public, anon, authenticated;
grant execute on function public.forget_unposted_media, public.media_ready, public.media_failed to service_role;

-- media-cleanup runs every hour.
select cron.schedule(
  'media-cleanup',
  '17 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/media-cleanup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
