-- D6: when a seller lowers the price of a live listing, everyone who saved it is notified. The notification
-- links to the listing and shows its price at the time.
alter table public.notifications
  add column listing_id uuid references public.listings (id) on delete cascade,
  add column price_pence integer;

create function public.notify_price_drop()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'live' and new.price_pence < old.price_pence then
    insert into public.notifications (user_id, kind, listing_id, price_pence)
    select s.user_id, 'price_drop', new.id, new.price_pence
    from public.saved_listings s
    where s.listing_id = new.id and s.user_id <> new.seller_id;
  end if;
  return new;
end;
$$;

create trigger listings_notify_price_drop after update of price_pence on public.listings
  for each row execute function public.notify_price_drop();

revoke execute on function public.notify_price_drop from public, anon, authenticated;
