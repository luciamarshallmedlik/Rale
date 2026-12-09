-- D5 Occasions, brought forward from M3: personal Shop feeds such as "Work" or
-- "Bella's 30th". Each occasion keeps its own search and filters, which match
-- the Shop's search_shop parameters. Starting from Fitting answers waits for M3.

create table public.occasions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40 and name = btrim(name)),
  query text not null default '' check (char_length(query) <= 100),
  sold_by text not null default 'everyone' check (sold_by in ('everyone', 'individuals', 'brands')),
  sizes text[] not null default '{}' check (cardinality(sizes) <= 50),
  min_price_pence integer check (min_price_pence >= 0),
  max_price_pence integer check (max_price_pence >= 0),
  colours text[] not null default '{}' check (cardinality(colours) <= 50),
  brand_ids bigint[] not null default '{}' check (cardinality(brand_ids) <= 200),
  conditions text[] not null default '{}' check (cardinality(conditions) <= 20),
  delivery_speeds public.delivery_speed[] not null default '{}',
  created_at timestamptz not null default now()
);

create unique index occasions_name_per_person on public.occasions (user_id, lower(name));

create function public.limit_occasions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('occasions' || new.user_id::text));
  if (select count(*) from public.occasions where user_id = new.user_id) >= 20 then
    raise exception 'You can have up to 20 occasions. Remove one to add another.' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_occasions from public, anon, authenticated;

create trigger occasions_limit before insert on public.occasions
  for each row execute function public.limit_occasions();

alter table public.occasions enable row level security;

create policy "People see their own occasions" on public.occasions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People add their own occasions" on public.occasions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "People change their own occasions" on public.occasions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "People remove their own occasions" on public.occasions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.occasions from anon, authenticated;
grant select, delete on public.occasions to authenticated;
grant insert (name, query, sold_by, sizes, min_price_pence, max_price_pence, colours, brand_ids, conditions, delivery_speeds)
  on public.occasions to authenticated;
grant update (name, query, sold_by, sizes, min_price_pence, max_price_pence, colours, brand_ids, conditions, delivery_speeds)
  on public.occasions to authenticated;
