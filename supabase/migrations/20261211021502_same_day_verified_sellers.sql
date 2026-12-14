-- Same day is only for verified sellers and verified brands. Anyone can apply to be a verified seller;
-- an Admin approves them (the application and the admin screen come with the admin tools).
alter table public.profiles add column is_verified_seller boolean not null default false;

create function public.can_offer_same_day(p_seller_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_verified_seller or p.is_verified_brand from public.profiles p where p.id = p_seller_id), false);
$$;

-- Pieces and default speeds already chosen by sellers who aren't verified lose same day. A piece left with
-- no speed gets next day and standard, the defaults every new seller starts with.
update public.listings
set delivery_speeds = case
  when delivery_speeds = '{same_day}' then '{next_day,standard}'
  else array_remove(delivery_speeds, 'same_day')
end
where 'same_day' = any (delivery_speeds) and not public.can_offer_same_day(seller_id);

update public.seller_settings
set default_delivery_speeds = case
  when default_delivery_speeds = '{same_day}' then '{next_day,standard}'
  else array_remove(default_delivery_speeds, 'same_day')
end
where 'same_day' = any (default_delivery_speeds) and not public.can_offer_same_day(seller_id);

-- Every way of saving speeds goes through these, so an unverified seller can't add same day.
create function public.check_listing_same_day()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if 'same_day' = any (new.delivery_speeds) and not public.can_offer_same_day(new.seller_id) then
    raise exception 'Same day is only for verified sellers' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.check_default_same_day()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if 'same_day' = any (new.default_delivery_speeds) and not public.can_offer_same_day(new.seller_id) then
    raise exception 'Same day is only for verified sellers' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger listings_same_day_verified before insert or update of delivery_speeds on public.listings
  for each row execute function public.check_listing_same_day();
create trigger seller_settings_same_day_verified before insert or update of default_delivery_speeds on public.seller_settings
  for each row execute function public.check_default_same_day();

revoke execute on function public.can_offer_same_day, public.check_listing_same_day, public.check_default_same_day
  from public, anon, authenticated;
