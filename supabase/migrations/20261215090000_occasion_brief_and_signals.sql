-- D5: a new occasion starts from a name plus what I'm looking for ("padded shorts, light layers"). Claude turns
-- that into a few search terms (looks_for), and a listing matches the occasion when it matches any of them.
-- Each occasion then learns from what I open, save and mark in it (occasion_signals), apart from my other ones.

alter table public.occasions
  add column brief text not null default '' constraint occasions_brief check (char_length(brief) <= 200),
  add column looks_for text[] not null default '{}'
    constraint occasions_looks_for check (cardinality(looks_for) <= 12 and array_to_string(looks_for, ',') ~ '^([A-Za-z ]{1,40}(,|$))*$');
-- looks_for is written only by the plan-occasion edge function.
grant insert (brief), update (brief) on public.occasions to authenticated;

-- True when every word of at least one term appears in the text. No terms means no limit.
create function public.matches_any_term(haystack text, terms text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(terms) = 0 or exists (
    select 1
    from unnest(terms) as term
    where not exists (
      select 1
      from unnest(string_to_array(lower(btrim(term)), ' ')) as word
      where word <> ''
        and haystack not ilike '%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
  );
$$;

drop function public.search_shop(text, text, text[], integer, integer, text[], bigint[], text[], public.delivery_speed[], text[], integer, integer);
create function public.search_shop(
  p_query text default '',
  p_sold_by text default 'everyone',
  p_sizes text[] default '{}',
  p_min_price_pence integer default null,
  p_max_price_pence integer default null,
  p_colours text[] default '{}',
  p_brand_ids bigint[] default '{}',
  p_conditions text[] default '{}',
  p_delivery_speeds public.delivery_speed[] default '{}',
  p_fabrics text[] default '{}',
  p_looks_for text[] default '{}',
  p_limit integer default 60,
  p_offset integer default 0
)
returns setof public.listings
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_sold_by not in ('everyone', 'individuals', 'brands') then
    raise exception 'Unknown seller filter.' using errcode = '22023';
  end if;
  if p_limit not between 1 and 100 or p_offset < 0 or char_length(p_query) > 100
     or cardinality(p_fabrics) > 20 or exists (select 1 from unnest(p_fabrics) f where f !~ '^[A-Za-z ]{1,30}$')
     or cardinality(p_looks_for) > 12 or exists (select 1 from unnest(p_looks_for) t where t !~ '^[A-Za-z ]{1,40}$') then
    raise exception 'Invalid search.' using errcode = '22023';
  end if;

  return query
  select l.*
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  join public.brands b on b.id = l.brand_id
  where l.status = 'live'
    and (p_sold_by = 'everyone' or p.is_verified_brand = (p_sold_by = 'brands'))
    and (cardinality(p_sizes) = 0 or l.size = any (p_sizes))
    and (p_min_price_pence is null or l.price_pence >= p_min_price_pence)
    and (p_max_price_pence is null or l.price_pence <= p_max_price_pence)
    and (cardinality(p_colours) = 0 or l.colours && p_colours)
    and (cardinality(p_brand_ids) = 0 or l.brand_id = any (p_brand_ids))
    and (cardinality(p_conditions) = 0 or l.condition = any (p_conditions))
    and (cardinality(p_delivery_speeds) = 0 or l.delivery_speeds && p_delivery_speeds)
    and (cardinality(p_fabrics) = 0 or exists (select 1 from unnest(p_fabrics) f where l.fabric ilike '%' || f || '%'))
    and public.matches_any_term(concat_ws(' ', l.title, b.name, l.category, l.fabric, array_to_string(l.colours, ' ')), array[p_query])
    and public.matches_any_term(concat_ws(' ', l.title, b.name, l.category, l.fabric, array_to_string(l.colours, ' ')), p_looks_for)
  order by l.published_at desc, l.id
  limit p_limit offset p_offset;
end;
$$;
revoke execute on function public.search_shop from public;
grant execute on function public.search_shop to anon, authenticated;

create or replace function public.listing_matches_occasion(l public.listings, o public.occasions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    (o.query <> '' or o.sold_by <> 'everyone' or cardinality(o.sizes) > 0 or o.min_price_pence is not null
      or o.max_price_pence is not null or cardinality(o.colours) > 0 or cardinality(o.fabrics) > 0
      or cardinality(o.brand_ids) > 0 or cardinality(o.conditions) > 0 or cardinality(o.delivery_speeds) > 0
      or cardinality(o.looks_for) > 0)
    and (o.sold_by = 'everyone' or (select p.is_verified_brand from public.profiles p where p.id = l.seller_id) = (o.sold_by = 'brands'))
    and (cardinality(o.sizes) = 0 or l.size = any (o.sizes))
    and (o.min_price_pence is null or l.price_pence >= o.min_price_pence)
    and (o.max_price_pence is null or l.price_pence <= o.max_price_pence)
    and (cardinality(o.colours) = 0 or l.colours && o.colours)
    and (cardinality(o.fabrics) = 0 or exists (select 1 from unnest(o.fabrics) f where l.fabric ilike '%' || f || '%'))
    and (cardinality(o.brand_ids) = 0 or l.brand_id = any (o.brand_ids))
    and (cardinality(o.conditions) = 0 or l.condition = any (o.conditions))
    and (cardinality(o.delivery_speeds) = 0 or l.delivery_speeds && o.delivery_speeds)
    and public.matches_any_term(
      concat_ws(' ', l.title, (select b.name from public.brands b where b.id = l.brand_id), l.category, l.fabric, array_to_string(l.colours, ' ')),
      array[o.query])
    and public.matches_any_term(
      concat_ws(' ', l.title, (select b.name from public.brands b where b.id = l.brand_id), l.category, l.fabric, array_to_string(l.colours, ' ')),
      o.looks_for);
$$;
revoke execute on function public.listing_matches_occasion from public, anon, authenticated;

-- What I did with a piece inside one occasion: opened it, saved it, or said More like this / Not for this.
create table public.occasion_signals (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  occasion_id uuid not null references public.occasions (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  signal text not null constraint occasion_signals_signal check (signal in ('opened', 'saved', 'more', 'less')),
  created_at timestamptz not null default now(),
  primary key (occasion_id, listing_id, signal)
);
create index occasion_signals_user on public.occasion_signals (user_id);
alter table public.occasion_signals enable row level security;
create policy "People see their own occasion signals" on public.occasion_signals for select to authenticated
  using (user_id = (select auth.uid()));
create policy "People add signals to their own occasions" on public.occasion_signals for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.occasions o where o.id = occasion_id and o.user_id = (select auth.uid()))
  );
create policy "People remove their own occasion signals" on public.occasion_signals for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.occasion_signals from anon, authenticated;
grant select, delete on public.occasion_signals to authenticated;
grant insert (occasion_id, listing_id, signal) on public.occasion_signals to authenticated;

-- One row per time Claude planned an occasion's search, for the daily limit and cost. Edge function only.
create table public.occasion_plan_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  model text not null,
  outcome text not null constraint occasion_plan_runs_outcome check (outcome in ('planned', 'failed')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index occasion_plan_runs_user_created on public.occasion_plan_runs (user_id, created_at);
alter table public.occasion_plan_runs enable row level security;
revoke all on public.occasion_plan_runs from anon, authenticated;
