-- S8: listing view counts for the seller dashboard. A signed in person opening a live listing counts once a day;
-- the seller's own visits don't count. Only the seller sees the numbers.
create table public.listing_views (
  listing_id uuid not null references public.listings (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_on date not null default (now() at time zone 'Europe/London')::date,
  primary key (listing_id, viewer_id, viewed_on)
);

-- Rows are read and written only through the functions below.
alter table public.listing_views enable row level security;
revoke all on public.listing_views from anon, authenticated, service_role;

create function public.record_listing_view(p_listing_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.listing_views (listing_id, viewer_id)
  select l.id, auth.uid() from public.listings l
  where l.id = p_listing_id and l.status = 'live' and auth.uid() is not null and l.seller_id <> auth.uid()
  on conflict do nothing;
$$;

create function public.my_listing_views()
returns table (listing_id uuid, views integer)
language sql
stable
security definer
set search_path = ''
as $$
  select v.listing_id, count(*)::integer
  from public.listing_views v
  join public.listings l on l.id = v.listing_id
  where l.seller_id = auth.uid()
  group by v.listing_id;
$$;

revoke execute on function public.record_listing_view, public.my_listing_views from public, anon, authenticated;
grant execute on function public.record_listing_view, public.my_listing_views to authenticated;
