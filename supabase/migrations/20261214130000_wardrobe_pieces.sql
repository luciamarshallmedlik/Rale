-- W2: film my wardrobe. The same guided capture as selling makes one draft wardrobe piece per item; the AI fills in
-- its category, colours, fabric, pattern and brand; I confirm, edit or delete each one. Pieces and their photos are
-- private (the photos live in a private bucket). Making a piece public comes with W3.
create table public.wardrobe_pieces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  front_photo_path text not null,
  back_photo_path text not null,
  transcript text not null default '' constraint wardrobe_pieces_transcript_length check (char_length(transcript) <= 5000),
  status text not null default 'draft' constraint wardrobe_pieces_status check (status in ('draft', 'saved')),
  ai_status text not null default 'pending' constraint wardrobe_pieces_ai_status check (ai_status in ('pending', 'drafting', 'drafted', 'failed')),
  ai_started_at timestamptz,
  category text,
  colours text[] not null default '{}',
  fabric text constraint wardrobe_pieces_fabric_length check (char_length(fabric) <= 60),
  pattern text constraint wardrobe_pieces_pattern check (pattern in ('Plain', 'Stripes', 'Spots', 'Check', 'Floral', 'Animal print', 'Graphic', 'Other')),
  brand_id bigint references public.brands (id),
  created_at timestamptz not null default now(),
  unique (owner_id, front_photo_path)
);

create index wardrobe_pieces_owner on public.wardrobe_pieces (owner_id, created_at desc);

alter table public.wardrobe_pieces enable row level security;
create policy "People see their own wardrobe" on public.wardrobe_pieces for select to authenticated using (owner_id = (select auth.uid()));
create policy "People delete their own wardrobe pieces" on public.wardrobe_pieces for delete to authenticated using (owner_id = (select auth.uid()));
grant select, delete on public.wardrobe_pieces to authenticated;
grant select, update on public.wardrobe_pieces to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-photos', 'wardrobe-photos', false, 1048576, array['image/jpeg']);

create policy "People upload wardrobe photos to their own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "People see their own wardrobe photos" on storage.objects for select to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "People delete their own wardrobe photos" on storage.objects for delete to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Creates the draft piece for one filmed item. Safe to call again after losing signal. Shares the daily safety limit
-- with selling capture, counted separately.
create function public.capture_wardrobe_piece(p_front_photo_path text, p_back_photo_path text, p_transcript text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_photo_pattern text := '^' || v_me::text || '/[a-z0-9]{6,40}_(front|back)\.jpg$';
  v_piece_id uuid;
  v_limit integer;
begin
  if v_me is null then
    raise exception 'You need to be signed in.' using errcode = '28000';
  end if;
  if p_front_photo_path is null or p_front_photo_path !~ v_photo_pattern
     or p_back_photo_path is null or p_back_photo_path !~ v_photo_pattern
     or p_front_photo_path = p_back_photo_path then
    raise exception 'Something went wrong with this piece''s photos. Take them again.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_transcript, '')) > 5000 then
    raise exception 'That description is too long. Keep it under a few minutes.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('capture_wardrobe_piece' || v_me::text));
  select id into v_piece_id from public.wardrobe_pieces where owner_id = v_me and front_photo_path = p_front_photo_path;
  if found then
    return v_piece_id;
  end if;

  select value into v_limit from public.business_rules where key = 'capture_daily_limit';
  if (
    select count(*) from public.wardrobe_pieces
    where owner_id = v_me and created_at >= (date_trunc('day', now() at time zone 'Europe/London') at time zone 'Europe/London')
  ) >= v_limit then
    raise exception 'You''ve reached today''s limit of % pieces. You can carry on tomorrow.', v_limit using errcode = '54000';
  end if;

  if not exists (select 1 from storage.objects where bucket_id = 'wardrobe-photos' and name = p_front_photo_path)
     or not exists (select 1 from storage.objects where bucket_id = 'wardrobe-photos' and name = p_back_photo_path) then
    raise exception 'This piece''s photos haven''t finished uploading.' using errcode = '22023';
  end if;

  insert into public.wardrobe_pieces (owner_id, front_photo_path, back_photo_path, transcript)
  values (v_me, p_front_photo_path, p_back_photo_path, coalesce(btrim(p_transcript), ''))
  returning id into v_piece_id;
  return v_piece_id;
end;
$$;

-- The drafting function claims a piece before asking Claude, so two requests never draft it twice.
create function public.claim_wardrobe_drafting(p_piece_id uuid, p_owner_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.wardrobe_pieces
    set ai_status = 'drafting', ai_started_at = now()
    where id = p_piece_id and owner_id = p_owner_id and status = 'draft'
      and (ai_status = 'pending' or (ai_status = 'drafting' and ai_started_at < now() - interval '5 minutes'))
    returning 1
  )
  select exists (select 1 from claimed);
$$;

-- Checks a piece's details against RALE's lists. Used for what Claude suggests and what I save.
create function public.wardrobe_details_problem(p_category text, p_colours text[], p_pattern text, p_brand_id bigint)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_category is not null and not exists (select 1 from public.listing_options where kind = 'category' and value = p_category)
      then 'Choose a category from the list.'
    when cardinality(coalesce(p_colours, '{}')) > 3
      or exists (select 1 from unnest(coalesce(p_colours, '{}')) c where not exists (select 1 from public.listing_options where kind = 'colour' and value = c))
      then 'Choose up to 3 colours from the list.'
    when p_pattern is not null and p_pattern not in ('Plain', 'Stripes', 'Spots', 'Check', 'Floral', 'Animal print', 'Graphic', 'Other')
      then 'Choose a pattern from the list.'
    when p_brand_id is not null and not exists (select 1 from public.brands where id = p_brand_id)
      then 'Choose a brand from the list.'
  end;
$$;

-- Saves what Claude worked out. Anything I already changed while it was drafting is kept; anything not on RALE's
-- lists is left empty.
create function public.apply_wardrobe_draft(p_piece_id uuid, p_category text, p_colours text[], p_fabric text, p_pattern text, p_brand_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category text := case when exists (select 1 from public.listing_options where kind = 'category' and value = p_category) then p_category end;
  v_colours text[] := array(select c from unnest(coalesce(p_colours, '{}')) c where exists (select 1 from public.listing_options where kind = 'colour' and value = c) limit 3);
  v_pattern text := case when p_pattern in ('Plain', 'Stripes', 'Spots', 'Check', 'Floral', 'Animal print', 'Graphic', 'Other') then p_pattern end;
  v_brand bigint := case when exists (select 1 from public.brands where id = p_brand_id and not is_banned) then p_brand_id end;
begin
  update public.wardrobe_pieces
  set ai_status = 'drafted',
      category = coalesce(category, v_category),
      colours = case when cardinality(colours) = 0 then v_colours else colours end,
      fabric = coalesce(fabric, nullif(left(btrim(p_fabric), 60), '')),
      pattern = coalesce(pattern, v_pattern),
      brand_id = coalesce(brand_id, v_brand)
  where id = p_piece_id and ai_status = 'drafting';
end;
$$;

-- W2: I check a draft piece, change anything, and save it to my wardrobe (or keep editing a saved one).
create function public.save_wardrobe_piece(p_piece_id uuid, p_category text, p_colours text[], p_fabric text, p_pattern text, p_brand_id bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_problem text := public.wardrobe_details_problem(p_category, p_colours, p_pattern, p_brand_id);
begin
  if p_category is null then
    raise exception 'Choose a category.' using errcode = '22023';
  end if;
  if v_problem is not null then
    raise exception '%', v_problem using errcode = '22023';
  end if;
  if char_length(coalesce(p_fabric, '')) > 60 then
    raise exception 'Keep the fabric to 60 characters.' using errcode = '22023';
  end if;
  update public.wardrobe_pieces
  set status = 'saved', category = p_category, colours = coalesce(p_colours, '{}'), fabric = nullif(btrim(p_fabric), ''),
      pattern = p_pattern, brand_id = p_brand_id,
      ai_status = case when ai_status in ('pending', 'drafting') then 'failed' else ai_status end
  where id = p_piece_id and owner_id = auth.uid();
  if not found then
    raise exception 'That piece has gone.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.capture_wardrobe_piece, public.claim_wardrobe_drafting, public.wardrobe_details_problem,
  public.apply_wardrobe_draft, public.save_wardrobe_piece from public, anon;
revoke execute on function public.claim_wardrobe_drafting, public.apply_wardrobe_draft from authenticated;
grant execute on function public.capture_wardrobe_piece, public.save_wardrobe_piece to authenticated;
grant execute on function public.claim_wardrobe_drafting, public.apply_wardrobe_draft to service_role;
