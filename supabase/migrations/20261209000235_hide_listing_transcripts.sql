-- What a seller says while filming is only for drafting their listing, never for buyers.
-- It moves out of listings (which buyers can read) into a table the app can't read at all;
-- the AI drafting Edge Function (S3) reads it with the service role.

create table public.listing_transcripts (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  transcript text not null default ''
    constraint listing_transcripts_length check (char_length(transcript) <= 5000)
);

alter table public.listing_transcripts enable row level security;
revoke all on public.listing_transcripts from anon, authenticated;

insert into public.listing_transcripts (listing_id, transcript)
select id, transcript from public.listings where ai_status is not null;

alter table public.listings drop column transcript;

create or replace function public.capture_piece(
  p_front_photo_path text,
  p_back_photo_path text,
  p_transcript text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_photo_pattern text := '^' || v_user_id::text || '/[a-z0-9]{6,40}_(front|back)\.jpg$';
  v_listing_id uuid;
  v_limit integer;
  v_captured_today integer;
begin
  if v_user_id is null then
    raise exception 'You need to be signed in to sell.' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id and not is_suspended) then
    raise exception 'Your account can''t list pieces right now.' using errcode = '42501';
  end if;

  if p_front_photo_path is null or p_front_photo_path !~ v_photo_pattern
     or p_back_photo_path is null or p_back_photo_path !~ v_photo_pattern
     or p_front_photo_path = p_back_photo_path then
    raise exception 'Something went wrong with this piece''s photos. Take them again.' using errcode = '22023';
  end if;

  if char_length(coalesce(p_transcript, '')) > 5000 then
    raise exception 'That description is too long. Keep it under a few minutes.' using errcode = '22023';
  end if;

  -- One capture at a time per seller, so two uploads can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtext('capture_piece' || v_user_id::text));

  -- The app retries after losing signal, so a piece that already has a draft returns it.
  select id into v_listing_id
  from public.listings
  where front_photo_path = p_front_photo_path and seller_id = v_user_id;
  if found then
    return v_listing_id;
  end if;

  select value into v_limit from public.business_rules where key = 'capture_daily_limit';
  select count(*) into v_captured_today
  from public.listings
  where seller_id = v_user_id
    and ai_status is not null
    and created_at >= (date_trunc('day', now() at time zone 'Europe/London') at time zone 'Europe/London');

  if v_captured_today >= v_limit then
    raise exception 'You''ve reached today''s limit of % pieces. You can carry on tomorrow.', v_limit
      using errcode = '54000';
  end if;

  if not exists (select 1 from storage.objects where bucket_id = 'listing-photos' and name = p_front_photo_path)
     or not exists (select 1 from storage.objects where bucket_id = 'listing-photos' and name = p_back_photo_path) then
    raise exception 'This piece''s photos haven''t finished uploading.' using errcode = '22023';
  end if;

  insert into public.listings (seller_id, status, front_photo_path, back_photo_path, ai_status)
  values (v_user_id, 'draft', p_front_photo_path, p_back_photo_path, 'pending')
  returning id into v_listing_id;

  insert into public.listing_transcripts (listing_id, transcript)
  values (v_listing_id, coalesce(btrim(p_transcript), ''));

  return v_listing_id;
end;
$$;

