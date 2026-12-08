-- D1–D4: listings, the Shop search, listing pages and saving.
-- The app can only read listings. Creating and editing them arrives with capture (S3–S6), on the server.

-- Seller status that changes what buyers see. Only admins set these (no update grant).
alter table public.profiles
  add column is_verified_brand boolean not null default false,
  add column is_suspended boolean not null default false;

-- RALE's brand list. A listing's brand must come from here; "Other / unbranded" is a row too.
create table public.brands (
  id bigint generated always as identity primary key,
  name text not null unique,
  is_banned boolean not null default false
);

insert into public.brands (name) values
  ('& Other Stories'), ('Arket'), ('Barbour'), ('COS'), ('Ganni'), ('ME+EM'), ('Other / unbranded');

-- The choices offered for each listing detail, in display order. Editable without an app release.
create table public.listing_options (
  kind text not null constraint listing_options_kind_valid check (kind in ('category', 'size', 'colour', 'condition')),
  value text not null,
  position smallint not null,
  primary key (kind, value)
);

insert into public.listing_options (kind, value, position)
select 'category', value, ordinality from unnest(array[
  'Tops', 'Shirts and blouses', 'Knitwear', 'Dresses', 'Skirts', 'Trousers', 'Jeans', 'Shorts',
  'Blazers', 'Coats and jackets', 'Activewear', 'Shoes', 'Bags', 'Accessories'
]) with ordinality as value
union all
select 'size', value, ordinality from unnest(array[
  'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL',
  '4', '6', '8', '10', '12', '14', '16', '18', '20', '22', 'One size'
]) with ordinality as value
union all
select 'colour', value, ordinality from unnest(array[
  'Black', 'White', 'Cream', 'Grey', 'Red', 'Pink', 'Orange', 'Yellow',
  'Green', 'Blue', 'Purple', 'Brown', 'Metallic', 'Multi'
]) with ordinality as value
union all
select 'condition', value, ordinality from unnest(array[
  'New with tags', 'Excellent', 'Very good', 'Good'
]) with ordinality as value;

create type public.delivery_speed as enum ('same_day', 'next_day', 'standard');

-- UK postage per delivery speed, in pence. Placeholder prices until CitySprint rates are confirmed.
create table public.postage_prices (
  speed public.delivery_speed primary key,
  price_pence integer not null constraint postage_prices_price_positive check (price_pence > 0)
);

insert into public.postage_prices (speed, price_pence) values
  ('same_day', 799), ('next_day', 499), ('standard', 350);

create type public.listing_status as enum ('draft', 'live', 'unavailable', 'sold', 'deleted');

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  status public.listing_status not null default 'draft',
  title text not null default '',
  brand_id bigint references public.brands (id),
  category text,
  size text,
  colours text[] not null default '{}',
  fabric text not null default '',
  condition text,
  description text not null default '',
  price_pence integer constraint listings_price_range check (price_pence between 100 and 1000000),
  delivery_speeds public.delivery_speed[] not null default '{}',
  front_photo_path text constraint listings_front_photo_own_folder check (front_photo_path like seller_id::text || '/%'),
  back_photo_path text constraint listings_back_photo_own_folder check (back_photo_path like seller_id::text || '/%'),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  -- Anything a buyer can see must have every detail filled in.
  constraint listings_published_is_complete check (
    status in ('draft', 'deleted') or (
      title <> '' and brand_id is not null and category is not null and size is not null
      and condition is not null and price_pence is not null and cardinality(delivery_speeds) > 0
      and front_photo_path is not null and published_at is not null
    )
  )
);

create index listings_live_newest on public.listings (published_at desc) where status = 'live';
create index listings_seller on public.listings (seller_id);

create table public.saved_listings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index saved_listings_listing on public.saved_listings (listing_id);

alter table public.brands enable row level security;
alter table public.listing_options enable row level security;
alter table public.postage_prices enable row level security;
alter table public.listings enable row level security;
alter table public.saved_listings enable row level security;

create policy "Anyone can see the brand list" on public.brands for select to anon, authenticated using (true);
create policy "Anyone can see listing options" on public.listing_options for select to anon, authenticated using (true);
create policy "Anyone can see postage prices" on public.postage_prices for select to anon, authenticated using (true);

-- Buyers see listings for sale and sold ones (shown as "Sold"), never from banned brands or suspended sellers.
create policy "Anyone can see listings for sale or sold" on public.listings for select to anon, authenticated
using (
  status in ('live', 'sold')
  and exists (select 1 from public.profiles p where p.id = seller_id and not p.is_suspended)
  and exists (select 1 from public.brands b where b.id = brand_id and not b.is_banned)
);

create policy "Sellers can see their own listings" on public.listings for select to authenticated
using (seller_id = (select auth.uid()) and status <> 'deleted');

create policy "People can see what they saved" on public.saved_listings for select to authenticated
using (user_id = (select auth.uid()));

-- The listing check runs under the listings policies, so only visible listings can be saved.
create policy "People can save listings they can see" on public.saved_listings for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.listings l where l.id = listing_id));

create policy "People can unsave their own saves" on public.saved_listings for delete to authenticated
using (user_id = (select auth.uid()));

revoke all on public.brands, public.listing_options, public.postage_prices, public.listings, public.saved_listings
  from anon, authenticated;
grant select on public.brands, public.listing_options, public.postage_prices, public.listings to anon, authenticated;
grant select, delete on public.saved_listings to authenticated;
grant insert (user_id, listing_id) on public.saved_listings to authenticated;

-- The Shop: live listings, newest first, with combinable filters and word-by-word search.
-- Runs as the caller, so the listings policies above still apply.
create function public.search_shop(
  p_query text default '',
  p_sold_by text default 'everyone',
  p_sizes text[] default '{}',
  p_min_price_pence integer default null,
  p_max_price_pence integer default null,
  p_colours text[] default '{}',
  p_brand_ids bigint[] default '{}',
  p_conditions text[] default '{}',
  p_delivery_speeds public.delivery_speed[] default '{}',
  p_limit integer default 60,
  p_offset integer default 0
)
returns setof public.listings
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_sold_by not in ('everyone', 'individuals', 'brands') then
    raise exception 'Unknown seller filter.' using errcode = '22023';
  end if;
  if p_limit not between 1 and 100 or p_offset < 0 or char_length(p_query) > 100 then
    raise exception 'Invalid search.' using errcode = '22023';
  end if;

  return query
  select l.*
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  join public.brands b on b.id = l.brand_id
  where l.status = 'live'
    and (p_sold_by = 'everyone' or p.is_verified_brand = (p_sold_by = 'brands'))
    and (cardinality(p_sizes) = 0 or l.size = any (p_sizes))
    and (p_min_price_pence is null or l.price_pence >= p_min_price_pence)
    and (p_max_price_pence is null or l.price_pence <= p_max_price_pence)
    and (cardinality(p_colours) = 0 or l.colours && p_colours)
    and (cardinality(p_brand_ids) = 0 or l.brand_id = any (p_brand_ids))
    and (cardinality(p_conditions) = 0 or l.condition = any (p_conditions))
    and (cardinality(p_delivery_speeds) = 0 or l.delivery_speeds && p_delivery_speeds)
    and not exists (
      select 1
      from unnest(string_to_array(lower(btrim(p_query)), ' ')) as word
      where word <> ''
        and concat_ws(' ', l.title, b.name, l.category, l.fabric, array_to_string(l.colours, ' '))
          not ilike '%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
  order by l.published_at desc, l.id
  limit p_limit offset p_offset;
end;
$$;

revoke execute on function public.search_shop from public;
grant execute on function public.search_shop to anon, authenticated;

-- Listing photos: public to view. Uploads arrive with capture (S2).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 1048576, array['image/jpeg']);
