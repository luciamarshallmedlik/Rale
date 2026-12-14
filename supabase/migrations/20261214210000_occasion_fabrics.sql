-- D5: occasions and the Shop filter by fabric too. Listings keep fabric as free text ("80% wool, 20% cashmere"),
-- so a fabric matches any listing whose fabric mentions it. A new occasion starts from my Fitting colours and fabrics.
alter table public.occasions add column fabrics text[] not null default '{}'
  constraint occasions_fabrics check (cardinality(fabrics) <= 20 and array_to_string(fabrics, ',') ~ '^([A-Za-z ]{1,30}(,|$))*$');
grant insert (fabrics), update (fabrics) on public.occasions to authenticated;

drop function public.search_shop(text, text, text[], integer, integer, text[], bigint[], text[], public.delivery_speed[], integer, integer);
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
  p_fabrics text[] default '{}',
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
  if p_limit not between 1 and 100 or p_offset < 0 or char_length(p_query) > 100
     or cardinality(p_fabrics) > 20 or exists (select 1 from unnest(p_fabrics) f where f !~ '^[A-Za-z ]{1,30}$') then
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
    and (cardinality(p_fabrics) = 0 or exists (select 1 from unnest(p_fabrics) f where l.fabric ilike '%' || f || '%'))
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
