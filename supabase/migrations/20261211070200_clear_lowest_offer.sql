-- Lets the app clear a lowest offer by leaving the amount out.
-- Sets or clears the lowest offer on the seller's own listing. Not a price: it only blocks low offers.
create or replace function public.set_lowest_offer(p_listing_id uuid, p_lowest_offer_pence integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
begin
  select * into v_listing from public.listings where id = p_listing_id and seller_id = auth.uid() and status <> 'deleted';
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
  if p_lowest_offer_pence is null then
    delete from public.listing_offer_floors where listing_id = p_listing_id;
    return;
  end if;
  if p_lowest_offer_pence < 100 or (v_listing.price_pence is not null and p_lowest_offer_pence >= v_listing.price_pence) then
    raise exception 'The lowest offer must be at least £1 and below the price.' using errcode = '22023';
  end if;
  insert into public.listing_offer_floors (listing_id, lowest_offer_pence) values (p_listing_id, p_lowest_offer_pence)
  on conflict (listing_id) do update set lowest_offer_pence = excluded.lowest_offer_pence;
end;
$$;

