-- W7: each "Does this fit my wardrobe?" check, with its AI cost. The edge function allows 30 a day per person.
create table public.fit_check_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  model text not null,
  outcome text not null constraint fit_check_runs_outcome check (outcome in ('checked', 'failed')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index fit_check_runs_user on public.fit_check_runs (user_id, created_at);
alter table public.fit_check_runs enable row level security;
grant select, insert on public.fit_check_runs to service_role;
grant select on public.occasions to service_role;
