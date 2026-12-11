-- C1 Bag: buyers collect live pieces before checking out one seller at a time.
-- A piece stays in the bag after it sells or goes unavailable, and is shown as "No longer available".

create table public.bag_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index bag_items_listing on public.bag_items (listing_id);

create function public.limit_bag_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('bag' || new.user_id::text));
  if (select count(*) from public.bag_items where user_id = new.user_id) >= 100 then
    raise exception 'Your bag is full. Check out or remove some pieces first.' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_bag_items from public, anon, authenticated;

create trigger bag_items_limit before insert on public.bag_items
  for each row execute function public.limit_bag_items();

alter table public.bag_items enable row level security;

create policy "People see their own bag" on public.bag_items for select to authenticated
  using (user_id = (select auth.uid()));
-- The listings policy already hides banned brands and suspended sellers, so a visible live
-- listing is one that can be bought. Nobody can put their own piece in their bag.
create policy "People add pieces for sale to their own bag" on public.bag_items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.status = 'live' and l.seller_id <> (select auth.uid())
    )
  );
create policy "People remove pieces from their own bag" on public.bag_items for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.bag_items from anon, authenticated;
grant select, delete on public.bag_items to authenticated;
grant insert (listing_id) on public.bag_items to authenticated;

-- My bag, newest first, with what each piece card needs. Security definer so pieces that have
-- since sold or gone unavailable still show (the listings policy would hide them), marked not available.
create function public.get_bag()
returns table (
  listing_id uuid,
  added_at timestamptz,
  title text,
  price_pence integer,
  size text,
  front_photo_path text,
  delivery_speeds public.delivery_speed[],
  seller_id uuid,
  seller_username text,
  seller_display_name text,
  seller_avatar_path text,
  seller_is_brand boolean,
  available boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    bi.created_at,
    l.title,
    l.price_pence,
    l.size,
    l.front_photo_path,
    l.delivery_speeds,
    p.id,
    p.username,
    p.display_name,
    p.avatar_path,
    p.is_verified_brand,
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false)
  from public.bag_items bi
  join public.listings l on l.id = bi.listing_id
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where bi.user_id = auth.uid()
  order by bi.created_at desc, l.id;
$$;

revoke execute on function public.get_bag from public, anon;
grant execute on function public.get_bag to authenticated;
