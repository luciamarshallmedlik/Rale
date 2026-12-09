-- S4: sellers review each draft, edit it, then confirm it (it goes live) or delete it.
-- The app can't write listings directly; these functions check every value on the server.

-- Saves what the seller has filled in so far. Empty fields are allowed until they confirm.
create function public.save_draft(
  p_listing_id uuid,
  p_title text,
  p_brand_id bigint,
  p_category text,
  p_size text,
  p_colours text[],
  p_fabric text,
  p_condition text,
  p_description text,
  p_price_pence integer,
  p_delivery_speeds public.delivery_speed[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_brand_id bigint;
  v_colours text[] := coalesce(p_colours, '{}');
begin
  select brand_id into v_current_brand_id
  from public.listings
  where id = p_listing_id and seller_id = v_user_id and status = 'draft';
  if not found then
    raise exception 'We couldn''t find that draft. It may have been confirmed or deleted.' using errcode = 'P0002';
  end if;

  if char_length(btrim(coalesce(p_title, ''))) > 80 then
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

  if p_brand_id is not null and p_brand_id is distinct from v_current_brand_id then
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

  update public.listings
  set title = btrim(coalesce(p_title, '')),
      brand_id = p_brand_id,
      category = p_category,
      size = p_size,
      colours = (select coalesce(array_agg(distinct c), '{}') from unnest(v_colours) c),
      fabric = btrim(coalesce(p_fabric, '')),
      condition = p_condition,
      description = btrim(coalesce(p_description, '')),
      price_pence = p_price_pence,
      delivery_speeds = (select coalesce(array_agg(distinct s), '{}') from unnest(coalesce(p_delivery_speeds, '{}')) s)
  where id = p_listing_id;
end;
$$;

-- Puts a complete draft up for sale.
create function public.confirm_draft(p_listing_id uuid)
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
  where id = p_listing_id and seller_id = v_user_id and status = 'draft'
  for update;
  if not found then
    raise exception 'We couldn''t find that draft. It may have been confirmed or deleted.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.profiles where id = v_user_id and is_suspended) then
    raise exception 'Your account can''t list pieces right now.' using errcode = '42501';
  end if;

  if v_listing.title = '' or v_listing.brand_id is null or v_listing.category is null or v_listing.size is null
     or v_listing.condition is null or v_listing.price_pence is null or cardinality(v_listing.delivery_speeds) = 0
     or v_listing.front_photo_path is null then
    raise exception 'Add the title, brand, category, size, condition, price and a delivery speed before confirming.'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.brands where id = v_listing.brand_id and is_banned) then
    raise exception 'RALE doesn''t allow listings from this brand. Choose another brand.' using errcode = '22023';
  end if;

  update public.listings set status = 'live', published_at = now() where id = p_listing_id;
end;
$$;

-- Deletes a draft the seller doesn't want to sell. It stays in the database, hidden, as status 'deleted'.
create function public.delete_draft(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.listings
  set status = 'deleted'
  where id = p_listing_id and seller_id = auth.uid() and status = 'draft';
  if not found then
    raise exception 'We couldn''t find that draft. It may have been confirmed or deleted.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.save_draft(uuid, text, bigint, text, text, text[], text, text, text, integer, public.delivery_speed[]),
  public.confirm_draft(uuid), public.delete_draft(uuid) from public, anon;
grant execute on function public.save_draft(uuid, text, bigint, text, text, text[], text, text, text, integer, public.delivery_speed[]),
  public.confirm_draft(uuid), public.delete_draft(uuid) to authenticated;
