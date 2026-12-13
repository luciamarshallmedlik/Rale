-- W8: an estimate of what my saved, unarchived wardrobe could sell for, from prices paid on RALE.
-- A piece takes the median price of sold pieces with the same brand and category, or failing that the same
-- category, needing at least 3 sales either way so no single buyer's price shows. Pieces with neither aren't counted.
create function public.my_wardrobe_value()
returns table (estimate_pence bigint, counted integer, left_out integer)
language sql
stable
security definer
set search_path = ''
as $$
  with sales as (
    select l.category, l.brand_id, i.price_pence
    from public.order_items i
    join public.orders o on o.id = i.order_id
    join public.listings l on l.id = i.listing_id
    where o.status in ('placed', 'accepted') and l.status = 'sold' and l.category is not null
  ),
  by_brand as (
    select category, brand_id, percentile_cont(0.5) within group (order by price_pence) as median
    from sales where brand_id is not null group by category, brand_id having count(*) >= 3
  ),
  by_category as (
    select category, percentile_cont(0.5) within group (order by price_pence) as median
    from sales group by category having count(*) >= 3
  ),
  pieces as (
    select coalesce(b.median, c.median) as median
    from public.wardrobe_pieces p
    left join by_brand b on b.category = p.category and b.brand_id = p.brand_id
    left join by_category c on c.category = p.category
    where p.owner_id = (select auth.uid()) and p.status = 'saved' and p.archived_at is null
  )
  select
    coalesce(round(sum(median)), 0)::bigint,
    count(median)::integer,
    (count(*) - count(median))::integer
  from pieces;
$$;

revoke execute on function public.my_wardrobe_value() from public, anon;
grant execute on function public.my_wardrobe_value() to authenticated;
