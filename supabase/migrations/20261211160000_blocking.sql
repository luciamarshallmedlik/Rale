-- A7: someone I've block can't see my profile or listings, and can't buy my pieces. Messages and offers were
-- already stopped both ways (M2, M1). Comments come with posts in M3.

-- Whether the owner of a profile or listing has blocked the person asking. Signed out people are never blocked.
create function public.is_blocked_by(p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocks where blocker_id = p_owner_id and blocked_id = auth.uid());
$$;

revoke execute on function public.is_blocked_by from public;
grant execute on function public.is_blocked_by to anon, authenticated;

drop policy "Profiles are visible to everyone" on public.profiles;
create policy "Profiles are visible except to people their owner blocked" on public.profiles for select to anon, authenticated
  using (not public.is_blocked_by(id));

drop policy "Anyone can see listings for sale or sold" on public.listings;
create policy "Anyone can see listings for sale or sold" on public.listings for select to anon, authenticated
using (
  status in ('live', 'sold')
  and exists (select 1 from public.profiles p where p.id = seller_id and not p.is_suspended)
  and exists (select 1 from public.brands b where b.id = brand_id and not b.is_banned)
  and not public.is_blocked_by(seller_id)
);

-- Checkout treats a blocker's pieces as unavailable to the person they blocked.
create or replace function public.checkout_pieces(p_listing_ids uuid[], p_buyer_id uuid)
returns table (
  id uuid,
  seller_id uuid,
  title text,
  price_pence integer,
  delivery_speeds public.delivery_speed[],
  buyable boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    l.seller_id,
    l.title,
    coalesce(public.offer_price(l.id, p_buyer_id, now()), l.price_pence),
    l.delivery_speeds,
    l.status = 'live' and not p.is_suspended and not coalesce(b.is_banned, false) and not public.listing_held(l.id, null, p_buyer_id)
      and not public.blocked_between(l.seller_id, p_buyer_id)
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where l.id = any (p_listing_ids) and l.status <> 'deleted';
$$;
