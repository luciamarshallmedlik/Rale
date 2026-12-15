-- S8: the Sell tab's "In demand now". The four categories people across RALE are saving and buying most in the
-- last 14 days, how that compares with the 14 days before, the range they sell for, and a photo. Only totals
-- leave the database, never who saved or bought what.
create function public.in_demand_now()
returns table (category text, change_percent integer, low_pence integer, high_pence integer, photo_path text)
language sql
stable
security definer
set search_path = ''
as $$
  with demand as (
    select l.category, s.created_at as at
    from public.saved_listings s
    join public.listings l on l.id = s.listing_id
    where s.created_at > now() - interval '28 days'
    union all
    select l.category, o.placed_at
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    join public.listings l on l.id = oi.listing_id
    where o.status = 'placed' and o.placed_at > now() - interval '28 days'
  ),
  counted as (
    select d.category,
      count(*) filter (where d.at > now() - interval '14 days') as recent,
      count(*) filter (where d.at <= now() - interval '14 days') as before
    from demand d
    where d.category is not null
    group by d.category
  ),
  top as (
    select * from counted where recent > 0 order by recent desc, category limit 4
  )
  select
    t.category,
    round((t.recent - t.before) * 100.0 / greatest(t.before, 1))::integer,
    coalesce(sold.low, live.low),
    coalesce(sold.high, live.high),
    (select l.front_photo_path
       from public.listings l
       left join public.saved_listings s on s.listing_id = l.id
       where l.category = t.category and l.status = 'live' and l.removed_at is null and l.front_photo_path is not null
       group by l.id
       order by count(s.listing_id) desc, l.published_at desc
       limit 1)
  from top t
  left join lateral (
    select min(oi.price_pence) as low, max(oi.price_pence) as high
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    join public.listings l on l.id = oi.listing_id
    where l.category = t.category and o.status = 'placed' and o.placed_at > now() - interval '90 days'
  ) sold on true
  left join lateral (
    select min(l.price_pence) as low, max(l.price_pence) as high
    from public.listings l
    where l.category = t.category and l.status = 'live' and l.removed_at is null
  ) live on true
  order by t.recent desc, t.category;
$$;
revoke execute on function public.in_demand_now from public, anon;
grant execute on function public.in_demand_now to authenticated;
