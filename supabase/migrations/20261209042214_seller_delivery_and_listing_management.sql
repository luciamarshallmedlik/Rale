-- S5: sellers choose delivery speeds. Same day needs a collection address in London,
-- and the speeds a seller picks become the defaults for their next pieces.
-- S6: sellers edit, pause and delete their listings. Sold pieces can't change.
-- Not yet checked: "not while it's in someone's bag at checkout or in an open order".
-- Bags and orders arrive in M1 (C1, C2), and that check is added to save_listing and delete_listing then.

-- Greater London, as postcode areas (letters only, e.g. 'SW') and outer districts (e.g. 'BR1').
-- Edge cases on the border can be changed here without an app release.
create table public.london_postcodes (
  code text primary key constraint london_postcodes_code_format check (code ~ '^[A-Z]{1,2}([0-9][A-Z0-9]?)?$')
);

insert into public.london_postcodes (code)
select unnest(array['E', 'EC', 'N', 'NW', 'SE', 'SW', 'W', 'WC'])
union all select 'BR' || n from generate_series(1, 7) n
union all select unnest(array['CR0', 'CR2', 'CR4', 'CR5', 'CR7', 'CR8', 'CR9'])
union all select unnest(array['DA5', 'DA6', 'DA7', 'DA8', 'DA14', 'DA15', 'DA16', 'DA17', 'DA18'])
union all select 'EN' || n from generate_series(1, 5) n
union all select 'HA' || n from generate_series(0, 9) n
union all select unnest(array['IG1', 'IG2', 'IG3', 'IG4', 'IG5', 'IG6', 'IG8', 'IG11'])
union all select unnest(array['KT1', 'KT2', 'KT3', 'KT4', 'KT5', 'KT6', 'KT9'])
union all select 'RM' || n from generate_series(1, 14) n
union all select 'SM' || n from generate_series(1, 6) n
union all select 'TW' || n from generate_series(1, 14) n
union all select 'UB' || n from generate_series(1, 11) n;

alter table public.london_postcodes enable row level security;
revoke all on public.london_postcodes from anon, authenticated;

-- One row per seller, created the first time they save a listing or a collection address.
create table public.seller_settings (
  seller_id uuid primary key references public.profiles (id) on delete cascade,
  default_delivery_speeds public.delivery_speed[] not null default '{next_day,standard}',
  collection_address text constraint seller_settings_address_length check (char_length(collection_address) between 1 and 200),
  collection_town text constraint seller_settings_town_length check (char_length(collection_town) between 1 and 60),
  collection_postcode text constraint seller_settings_postcode_format check (collection_postcode ~ '^[A-Z]{1,2}[0-9][A-Z0-9]? [0-9][A-Z]{2}$'),
  collection_in_london boolean not null default false,
  constraint seller_settings_address_complete check (
    (collection_address is null and collection_town is null and collection_postcode is null and not collection_in_london)
    or (collection_address is not null and collection_town is not null and collection_postcode is not null)
  )
);

alter table public.seller_settings enable row level security;

create policy "Sellers can see their own settings" on public.seller_settings for select to authenticated
using (seller_id = (select auth.uid()));

revoke all on public.seller_settings from anon, authenticated;
grant select on public.seller_settings to authenticated;

-- Saves the seller's collection address and returns whether it's in London.
-- Moving outside London takes same day off drafts and listings. A listing offering only
-- same day would be left with nothing, so the seller adds another speed to it first.
create function public.set_collection_address(p_address text, p_town text, p_postcode text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_address text := btrim(coalesce(p_address, ''));
  v_town text := btrim(coalesce(p_town, ''));
  v_postcode text := upper(regexp_replace(coalesce(p_postcode, ''), '\s', '', 'g'));
  v_outward text;
  v_in_london boolean;
begin
  if v_user_id is null then
    raise exception 'You need to be signed in to sell.' using errcode = '28000';
  end if;
  if v_address = '' or char_length(v_address) > 200 then
    raise exception 'Enter your address, up to 200 characters.' using errcode = '22023';
  end if;
  if v_town = '' or char_length(v_town) > 60 then
    raise exception 'Enter your town or city.' using errcode = '22023';
  end if;
  if v_postcode !~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$' then
    raise exception 'Enter a UK postcode, like E8 3PN.' using errcode = '22023';
  end if;

  v_outward := left(v_postcode, char_length(v_postcode) - 3);
  v_postcode := v_outward || ' ' || right(v_postcode, 3);
  select exists (
    select 1 from public.london_postcodes
    where code in (v_outward, substring(v_outward from '^[A-Z]+'))
  ) into v_in_london;

  -- Saving a listing takes the same lock, so its same day check can't race this change.
  perform pg_advisory_xact_lock(hashtext('seller_delivery' || v_user_id::text));

  if not v_in_london then
    if exists (
      select 1 from public.listings
      where seller_id = v_user_id and status in ('live', 'unavailable') and delivery_speeds = '{same_day}'
    ) then
      raise exception 'Some of your listings only offer same day, which needs a London address. Add next day or standard to them first.'
        using errcode = '22023';
    end if;

    update public.listings
    set delivery_speeds = array_remove(delivery_speeds, 'same_day')
    where seller_id = v_user_id and status in ('draft', 'live', 'unavailable') and 'same_day' = any (delivery_speeds);
  end if;

  insert into public.seller_settings (seller_id, collection_address, collection_town, collection_postcode, collection_in_london)
  values (v_user_id, v_address, v_town, v_postcode, v_in_london)
  on conflict (seller_id) do update
  set collection_address = excluded.collection_address,
      collection_town = excluded.collection_town,
      collection_postcode = excluded.collection_postcode,
      collection_in_london = excluded.collection_in_london,
      default_delivery_speeds = case
        when excluded.collection_in_london then public.seller_settings.default_delivery_speeds
        else array_remove(public.seller_settings.default_delivery_speeds, 'same_day')
      end;

  return v_in_london;
end;
$$;

-- Saves a draft, or a listing that's for sale or paused. Replaces save_draft.
-- A listing for sale must stay complete; a draft can have empty fields until it's confirmed.
drop function public.save_draft(uuid, text, bigint, text, text, text[], text, text, text, integer, public.delivery_speed[]);

create function public.save_listing(
  p_listing_id uuid,
  p_title text default null,
  p_brand_id bigint default null,
  p_category text default null,
  p_size text default null,
  p_colours text[] default null,
  p_fabric text default null,
  p_condition text default null,
  p_description text default null,
  p_price_pence integer default null,
  p_delivery_speeds public.delivery_speed[] default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_listing public.listings;
  v_title text := btrim(coalesce(p_title, ''));
  v_colours text[] := coalesce(p_colours, '{}');
  v_speeds public.delivery_speed[] := (select coalesce(array_agg(distinct s), '{}') from unnest(coalesce(p_delivery_speeds, '{}')) s);
begin
  perform pg_advisory_xact_lock(hashtext('seller_delivery' || v_user_id::text));

  select * into v_listing
  from public.listings
  where id = p_listing_id and seller_id = v_user_id and status in ('draft', 'live', 'unavailable', 'sold')
  for update;
  if not found then
    raise exception 'We couldn''t find that piece. It may have been deleted.' using errcode = 'P0002';
  end if;
  if v_listing.status = 'sold' then
    raise exception 'This piece has sold, so it can''t be changed.' using errcode = '22023';
  end if;

  if char_length(v_title) > 80 then
    raise exception 'Keep the title to 80 characters.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_fabric, ''))) > 100 then
    raise exception 'Keep the fabric to 100 characters.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) > 1000 then
    raise exception 'Keep the description to 1,000 characters.' using errcode = '22023';
  end if;
  if p_price_pence is not null and p_price_pence not between 100 and 1000000 then
    raise exception 'Price must be from £1 to £10,000.' using errcode = '22023';
  end if;

  if p_brand_id is not null and p_brand_id is distinct from v_listing.brand_id then
    if not exists (select 1 from public.brands where id = p_brand_id) then
      raise exception 'Choose a brand from the list.' using errcode = '22023';
    end if;
    if exists (select 1 from public.brands where id = p_brand_id and is_banned) then
      raise exception 'RALE doesn''t allow listings from this brand. Choose another brand.' using errcode = '22023';
    end if;
  end if;

  if p_category is not null and not exists (select 1 from public.listing_options where kind = 'category' and value = p_category) then
    raise exception 'Choose a category from the list.' using errcode = '22023';
  end if;
  if p_size is not null and not exists (select 1 from public.listing_options where kind = 'size' and value = p_size) then
    raise exception 'Choose a size from the list.' using errcode = '22023';
  end if;
  if p_condition is not null and not exists (select 1 from public.listing_options where kind = 'condition' and value = p_condition) then
    raise exception 'Choose a condition from the list.' using errcode = '22023';
  end if;
  if cardinality(v_colours) > 3
     or exists (select 1 from unnest(v_colours) c where c not in (select value from public.listing_options where kind = 'colour')) then
    raise exception 'Choose up to 3 colours from the list.' using errcode = '22023';
  end if;

  if 'same_day' = any (v_speeds) and not exists (
    select 1 from public.seller_settings where seller_id = v_user_id and collection_in_london
  ) then
    raise exception 'Same day is only for collection addresses in London.' using errcode = '22023';
  end if;

  if v_listing.status <> 'draft' and (
    v_title = '' or p_brand_id is null or p_category is null or p_size is null
    or p_condition is null or p_price_pence is null or cardinality(v_speeds) = 0
  ) then
    raise exception 'A listed piece needs a title, brand, category, size, condition, price and a delivery speed.'
      using errcode = '22023';
  end if;

  update public.listings
  set title = v_title,
      brand_id = p_brand_id,
      category = p_category,
      size = p_size,
      colours = (select coalesce(array_agg(distinct c), '{}') from unnest(v_colours) c),
      fabric = btrim(coalesce(p_fabric, '')),
      condition = p_condition,
      description = btrim(coalesce(p_description, '')),
      price_pence = p_price_pence,
      delivery_speeds = v_speeds
  where id = p_listing_id;

  if cardinality(v_speeds) > 0 then
    insert into public.seller_settings (seller_id, default_delivery_speeds)
    values (v_user_id, v_speeds)
    on conflict (seller_id) do update set default_delivery_speeds = excluded.default_delivery_speeds;
  end if;
end;
$$;

-- Pauses a listing (buyers stop seeing it) or puts it back up for sale.
create function public.set_listing_available(p_listing_id uuid, p_available boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_listing public.listings;
begin
  select * into v_listing
  from public.listings
  where id = p_listing_id and seller_id = v_user_id and status in ('live', 'unavailable', 'sold')
  for update;
  if not found then
    raise exception 'We couldn''t find that listing. It may have been deleted.' using errcode = 'P0002';
  end if;
  if v_listing.status = 'sold' then
    raise exception 'This piece has sold, so it can''t be changed.' using errcode = '22023';
  end if;

  if p_available then
    if exists (select 1 from public.profiles where id = v_user_id and is_suspended) then
      raise exception 'Your account can''t list pieces right now.' using errcode = '42501';
    end if;
    if exists (select 1 from public.brands where id = v_listing.brand_id and is_banned) then
      raise exception 'RALE doesn''t allow listings from this brand. Choose another brand.' using errcode = '22023';
    end if;
  end if;

  update public.listings
  set status = case when coalesce(p_available, false) then 'live' else 'unavailable' end::public.listing_status
  where id = p_listing_id;
end;
$$;

-- Deletes a draft or a listing. It stays in the database, hidden, as status 'deleted'. Replaces delete_draft.
drop function public.delete_draft(uuid);

create function public.delete_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.listing_status;
begin
  select status into v_status
  from public.listings
  where id = p_listing_id and seller_id = auth.uid() and status <> 'deleted'
  for update;
  if not found then
    raise exception 'We couldn''t find that piece. It may have been deleted.' using errcode = 'P0002';
  end if;
  if v_status = 'sold' then
    raise exception 'This piece has sold, so it can''t be deleted.' using errcode = '22023';
  end if;

  update public.listings set status = 'deleted' where id = p_listing_id;
end;
$$;

-- New pieces start with the seller's default delivery speeds. Otherwise unchanged.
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
  v_speeds public.delivery_speed[];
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

  -- Takes the delivery lock so a London address change can't slip same day in between.
  perform pg_advisory_xact_lock(hashtext('seller_delivery' || v_user_id::text));
  select default_delivery_speeds into v_speeds from public.seller_settings where seller_id = v_user_id;

  insert into public.listings (seller_id, status, front_photo_path, back_photo_path, ai_status, delivery_speeds)
  values (v_user_id, 'draft', p_front_photo_path, p_back_photo_path, 'pending', coalesce(v_speeds, '{next_day,standard}'))
  returning id into v_listing_id;

  insert into public.listing_transcripts (listing_id, transcript)
  values (v_listing_id, coalesce(btrim(p_transcript), ''));

  return v_listing_id;
end;
$$;

revoke execute on function
  public.set_collection_address(text, text, text),
  public.save_listing(uuid, text, bigint, text, text, text[], text, text, text, integer, public.delivery_speed[]),
  public.set_listing_available(uuid, boolean),
  public.delete_listing(uuid)
from public, anon;
grant execute on function
  public.set_collection_address(text, text, text),
  public.save_listing(uuid, text, bigint, text, text, text[], text, text, text, integer, public.delivery_speed[]),
  public.set_listing_available(uuid, boolean),
  public.delete_listing(uuid)
to authenticated;
