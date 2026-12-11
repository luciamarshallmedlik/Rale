-- T5 Trader status review. An individual seller who lists more than a set number of pieces in a calendar month
-- (London time) is flagged. A Moderator asks them to confirm how they sell, changes them to a business seller, or
-- clears the flag, always with a reason. A seller who is asked can declare again from the seller kind page.
insert into public.business_rules (key, value) values ('trader_review_listings_per_month', 50);

create table public.trader_reviews (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  month date not null,
  listings_count integer not null,
  status text not null default 'open' constraint trader_reviews_status check (status in ('open', 'asked', 'confirmed', 'made_business', 'cleared')),
  decision_reason text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint trader_reviews_once unique (seller_id, month)
);

-- Only the admin functions read this table.
alter table public.trader_reviews enable row level security;

create function public.flag_possible_trader()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Europe/London')::date;
  v_count integer;
begin
  if (select seller_kind from public.profiles where id = new.seller_id) is distinct from 'individual'
    or (select is_verified_brand from public.profiles where id = new.seller_id) then
    return null;
  end if;
  select count(*) into v_count from public.listings
  where seller_id = new.seller_id and published_at >= (v_month::timestamp at time zone 'Europe/London');
  if v_count > (select value from public.business_rules where key = 'trader_review_listings_per_month') then
    insert into public.trader_reviews (seller_id, month, listings_count)
    values (new.seller_id, v_month, v_count)
    on conflict (seller_id, month) do update set listings_count = excluded.listings_count;
  end if;
  return null;
end;
$$;

create trigger listings_flag_possible_trader
  after update of published_at on public.listings
  for each row
  when (new.published_at is not null and old.published_at is null)
  execute function public.flag_possible_trader();

create function public.trader_review_queue()
returns table (
  review_id uuid,
  seller_id uuid,
  username text,
  display_name text,
  month date,
  listings_count integer,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select r.id, r.seller_id, p.username, p.display_name, r.month, r.listings_count, r.status, r.created_at
  from public.trader_reviews r
  join public.profiles p on p.id = r.seller_id
  where r.status in ('open', 'asked', 'confirmed')
  order by r.status = 'asked', r.created_at;
end;
$$;

-- ask: the seller is asked to confirm. make_business: they become a business seller. clear: no further action.
create function public.decide_trader_review(p_review_id uuid, p_action text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.trader_reviews;
begin
  perform public.require_team_role('moderator');
  if p_action not in ('ask', 'make_business', 'clear') then
    raise exception 'Choose ask, make business or clear.' using errcode = '22023';
  end if;
  perform public.log_admin_action('trader_review_' || p_action, 'profile', (select seller_id::text from public.trader_reviews where id = p_review_id), p_reason,
    jsonb_build_object('review_id', p_review_id));
  update public.trader_reviews
  set status = case p_action when 'ask' then 'asked' when 'make_business' then 'made_business' else 'cleared' end,
      decision_reason = btrim(p_reason), decided_by = auth.uid(), decided_at = now()
  where id = p_review_id and status in ('open', 'asked', 'confirmed')
  returning * into v_review;
  if not found then
    raise exception 'That review is already closed.' using errcode = '22023';
  end if;
  if p_action = 'make_business' then
    update public.profiles set seller_kind = 'business' where id = v_review.seller_id;
    insert into public.notifications (user_id, kind, note) values (v_review.seller_id, 'seller_kind_changed', btrim(p_reason));
  elsif p_action = 'ask' then
    insert into public.notifications (user_id, kind, note) values (v_review.seller_id, 'trader_status_check', btrim(p_reason));
  end if;
end;
$$;

-- Declared once, or again when RALE asks the seller to confirm.
create or replace function public.set_seller_kind(p_kind public.seller_kind)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asked boolean := exists (select 1 from public.trader_reviews where seller_id = auth.uid() and status = 'asked');
begin
  if p_kind is null then
    raise exception 'Choose individual or business.' using errcode = '22023';
  end if;
  update public.profiles set seller_kind = p_kind where id = auth.uid() and (seller_kind is null or v_asked);
  if not found then
    raise exception 'You''ve already told us how you sell.' using errcode = '22023';
  end if;
  update public.trader_reviews set status = 'confirmed' where seller_id = auth.uid() and status = 'asked';
end;
$$;

create function public.my_trader_status_check()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.trader_reviews where seller_id = auth.uid() and status = 'asked');
$$;

revoke execute on function public.flag_possible_trader, public.trader_review_queue, public.decide_trader_review, public.my_trader_status_check
  from public, anon, authenticated;
grant execute on function public.trader_review_queue, public.decide_trader_review, public.my_trader_status_check to authenticated;
