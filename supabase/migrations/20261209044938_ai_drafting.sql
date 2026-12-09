-- S3: the draft-listing Edge Function asks Claude to fill in each captured piece.
-- Only the Edge Function (service role) can run these functions; the app can't.

-- 'drafting' marks a piece Claude is working on, so two requests can't both pay to draft it.
alter table public.listings drop constraint listings_ai_status_valid;
alter table public.listings
  add constraint listings_ai_status_valid check (ai_status in ('pending', 'drafting', 'drafted', 'failed')),
  add column ai_started_at timestamptz;

-- Every drafting attempt, with its token use, so the cost per piece can be tracked (SPEC risks table).
create table public.ai_drafting_runs (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.listings (id) on delete cascade,
  model text not null,
  outcome text not null constraint ai_drafting_runs_outcome_valid check (outcome in ('drafted', 'failed')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_input_tokens integer not null default 0,
  cache_creation_input_tokens integer not null default 0,
  error text,
  created_at timestamptz not null default now()
);

create index ai_drafting_runs_listing on public.ai_drafting_runs (listing_id);

alter table public.ai_drafting_runs enable row level security;
revoke all on public.ai_drafting_runs from anon, authenticated;

-- Takes a waiting piece for drafting. A piece stuck in 'drafting' for 5 minutes (the function
-- stopped part way) can be taken again. Returns false if it isn't this seller's, or is taken or done.
create function public.claim_ai_drafting(p_listing_id uuid, p_seller_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.listings
    set ai_status = 'drafting', ai_started_at = now()
    where id = p_listing_id
      and seller_id = p_seller_id
      and status = 'draft'
      and (ai_status = 'pending' or (ai_status = 'drafting' and ai_started_at < now() - interval '5 minutes'))
    returning 1
  )
  select exists (select 1 from claimed);
$$;

-- Saves what Claude worked out. Fields the seller already filled in while it was drafting are kept.
create function public.apply_ai_draft(
  p_listing_id uuid,
  p_title text,
  p_brand_id bigint,
  p_category text,
  p_size text,
  p_colours text[],
  p_fabric text,
  p_condition text,
  p_description text,
  p_price_pence integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(p_title, '')) > 80 or char_length(coalesce(p_fabric, '')) > 100
     or char_length(coalesce(p_description, '')) > 1000 then
    raise exception 'AI draft text is too long' using errcode = '22023';
  end if;
  if p_price_pence is not null and p_price_pence not between 100 and 1000000 then
    raise exception 'AI draft price is out of range' using errcode = '22023';
  end if;
  if p_brand_id is not null and not exists (select 1 from public.brands where id = p_brand_id) then
    raise exception 'AI draft brand is not on the list' using errcode = '22023';
  end if;
  if (p_category is not null and not exists (select 1 from public.listing_options where kind = 'category' and value = p_category))
     or (p_size is not null and not exists (select 1 from public.listing_options where kind = 'size' and value = p_size))
     or (p_condition is not null and not exists (select 1 from public.listing_options where kind = 'condition' and value = p_condition))
     or cardinality(coalesce(p_colours, '{}')) > 3
     or exists (select 1 from unnest(coalesce(p_colours, '{}')) c where c not in (select value from public.listing_options where kind = 'colour')) then
    raise exception 'AI draft option is not on the list' using errcode = '22023';
  end if;

  update public.listings
  set title = case when title = '' then coalesce(btrim(p_title), '') else title end,
      brand_id = coalesce(brand_id, p_brand_id),
      category = coalesce(category, p_category),
      size = coalesce(size, p_size),
      colours = case when cardinality(colours) = 0 then coalesce(p_colours, '{}') else colours end,
      fabric = case when fabric = '' then coalesce(btrim(p_fabric), '') else fabric end,
      condition = coalesce(condition, p_condition),
      description = case when description = '' then coalesce(btrim(p_description), '') else description end,
      price_pence = coalesce(price_pence, p_price_pence),
      ai_status = 'drafted'
  where id = p_listing_id and status = 'draft' and ai_status = 'drafting';
end;
$$;

revoke execute on function
  public.claim_ai_drafting(uuid, uuid),
  public.apply_ai_draft(uuid, text, bigint, text, text, text[], text, text, text, integer)
from public, anon, authenticated;
grant execute on function
  public.claim_ai_drafting(uuid, uuid),
  public.apply_ai_draft(uuid, text, bigint, text, text, text[], text, text, text, integer)
to service_role;

-- On this project new tables aren't open to service_role automatically,
-- so the draft-listing Edge Function gets exactly what it reads and writes.
grant select on public.listing_options, public.brands, public.listing_transcripts to service_role;
grant select (id, front_photo_path, back_photo_path, ai_status) on public.listings to service_role;
grant update (ai_status) on public.listings to service_role;
grant insert on public.ai_drafting_runs to service_role;
