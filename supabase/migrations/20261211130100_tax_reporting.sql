-- T6 HMRC reporting: when a seller reaches HMRC's reporting threshold in a calendar year (30 sales or about
-- £1,700), RALE tells them it reports them to HMRC and asks for their tax details. Two reminders follow, a week
-- apart; a week after the second, their payouts are held until they give them. Date of birth is already kept
-- in account_details from sign up.
insert into public.business_rules (key, value) values
  ('tax_report_sales', 30), ('tax_report_pence', 170000), ('tax_reminder_days', 7);

-- Private: only the seller sees their own. Admins export them with T6.
create table public.seller_tax_details (
  seller_id uuid primary key references public.profiles (id) on delete cascade,
  tax_id_kind text not null constraint seller_tax_id_kind check (tax_id_kind in ('nino', 'utr')),
  tax_id text not null,
  address text not null constraint seller_tax_address_length check (char_length(address) between 1 and 200),
  town text not null constraint seller_tax_town_length check (char_length(town) between 1 and 60),
  postcode text not null constraint seller_tax_postcode_format check (postcode ~ '^[A-Z]{1,2}[0-9][A-Z0-9]? [0-9][A-Z]{2}$'),
  submitted_at timestamptz not null default now(),
  constraint seller_tax_id_format check (
    (tax_id_kind = 'nino' and tax_id ~ '^[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z][0-9]{6}[A-D]$')
    or (tax_id_kind = 'utr' and tax_id ~ '^[0-9]{10}$')
  )
);

alter table public.seller_tax_details enable row level security;

create policy "Sellers see their own tax details" on public.seller_tax_details for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.seller_tax_details from anon, authenticated, service_role;
grant select on public.seller_tax_details to authenticated;

-- Each year a seller reaches the threshold: when they were asked, the reminders, and whether payouts are held.
create table public.seller_tax_prompts (
  seller_id uuid not null references public.profiles (id) on delete cascade,
  year integer not null,
  asked_at timestamptz not null default now(),
  reminders integer not null default 0 constraint seller_tax_prompts_reminders check (reminders between 0 and 2),
  last_told_at timestamptz not null default now(),
  payouts_held boolean not null default false,
  primary key (seller_id, year)
);

alter table public.seller_tax_prompts enable row level security;

create policy "Sellers see their own tax prompts" on public.seller_tax_prompts for select to authenticated
  using (seller_id = (select auth.uid()));

revoke all on public.seller_tax_prompts from anon, authenticated, service_role;
grant select on public.seller_tax_prompts to authenticated;

-- A seller's sales this calendar year (London time): how many, and their value.
create function public.tax_year_sales(p_seller_id uuid)
returns table (sales integer, sales_pence integer)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer, coalesce(sum(items_pence), 0)::integer
  from public.orders
  where seller_id = p_seller_id and status = 'placed'
    and placed_at >= make_timestamptz(extract(year from now() at time zone 'Europe/London')::integer, 1, 1, 0, 0, 0, 'Europe/London');
$$;

-- What the app shows a seller about tax reporting.
create function public.my_tax_status()
returns table (sales integer, sales_pence integer, reached boolean, details_given boolean, payouts_held boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.sales, s.sales_pence,
    s.sales >= (select value from public.business_rules where key = 'tax_report_sales')
      or s.sales_pence >= (select value from public.business_rules where key = 'tax_report_pence'),
    exists (select 1 from public.seller_tax_details where seller_id = auth.uid()),
    exists (select 1 from public.seller_tax_prompts where seller_id = auth.uid() and payouts_held)
      and not exists (select 1 from public.seller_tax_details where seller_id = auth.uid())
  from public.tax_year_sales(auth.uid()) s;
$$;

create function public.submit_tax_details(p_kind text, p_tax_id text, p_address text, p_town text, p_postcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tax_id text := upper(regexp_replace(coalesce(p_tax_id, ''), '\s', '', 'g'));
  v_postcode text := upper(regexp_replace(coalesce(p_postcode, ''), '\s', '', 'g'));
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('nino', 'utr') then
    raise exception 'Choose National Insurance number or UTR.' using errcode = '22023';
  end if;
  if p_kind = 'nino' and v_tax_id !~ '^[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z][0-9]{6}[A-D]$' then
    raise exception 'That doesn''t look like a National Insurance number. It''s 2 letters, 6 numbers and a letter.' using errcode = '22023';
  end if;
  if p_kind = 'utr' and v_tax_id !~ '^[0-9]{10}$' then
    raise exception 'A UTR is 10 numbers.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_address, ''))) not between 1 and 200 or char_length(btrim(coalesce(p_town, ''))) not between 1 and 60 then
    raise exception 'Add your address and town.' using errcode = '22023';
  end if;
  if v_postcode !~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$' then
    raise exception 'Enter a UK postcode, like E8 3PN.' using errcode = '22023';
  end if;
  v_postcode := left(v_postcode, char_length(v_postcode) - 3) || ' ' || right(v_postcode, 3);
  insert into public.seller_tax_details (seller_id, tax_id_kind, tax_id, address, town, postcode)
  values (auth.uid(), p_kind, v_tax_id, btrim(p_address), btrim(p_town), v_postcode)
  on conflict (seller_id) do update
  set tax_id_kind = excluded.tax_id_kind, tax_id = excluded.tax_id, address = excluded.address,
      town = excluded.town, postcode = excluded.postcode, submitted_at = now();
end;
$$;

-- Run by the deadline job: asks sellers who've reached the threshold for their tax details, reminds them
-- twice, then holds their payouts. Safe to run as often as it likes.
create function public.check_tax_thresholds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer := extract(year from now() at time zone 'Europe/London')::integer;
  v_gap interval := make_interval(days => (select value from public.business_rules where key = 'tax_reminder_days'));
  v_told integer := 0;
  v_seller record;
begin
  for v_seller in
    select o.seller_id from public.orders o
    where o.status = 'placed'
      and not exists (select 1 from public.seller_tax_details t where t.seller_id = o.seller_id)
      and not exists (select 1 from public.seller_tax_prompts tp where tp.seller_id = o.seller_id and tp.year = v_year)
    group by o.seller_id
  loop
    if exists (
      select 1 from public.tax_year_sales(v_seller.seller_id) s
      where s.sales >= (select value from public.business_rules where key = 'tax_report_sales')
         or s.sales_pence >= (select value from public.business_rules where key = 'tax_report_pence')
    ) then
      insert into public.seller_tax_prompts (seller_id, year) values (v_seller.seller_id, v_year);
      insert into public.notifications (user_id, kind) values (v_seller.seller_id, 'tax_details_needed');
      v_told := v_told + 1;
    end if;
  end loop;

  with reminded as (
    update public.seller_tax_prompts tp set reminders = reminders + 1, last_told_at = now()
    where tp.reminders < 2 and not tp.payouts_held and tp.last_told_at < now() - v_gap
      and not exists (select 1 from public.seller_tax_details t where t.seller_id = tp.seller_id)
    returning tp.seller_id
  )
  insert into public.notifications (user_id, kind) select seller_id, 'tax_details_needed' from reminded;

  with held as (
    update public.seller_tax_prompts tp set payouts_held = true, last_told_at = now()
    where tp.reminders = 2 and not tp.payouts_held and tp.last_told_at < now() - v_gap
      and not exists (select 1 from public.seller_tax_details t where t.seller_id = tp.seller_id)
    returning tp.seller_id
  )
  insert into public.notifications (user_id, kind) select seller_id, 'tax_payouts_held' from held;

  return v_told;
end;
$$;

-- C4 with T6: a seller whose payouts are held for missing tax details waits until they give them.
create or replace function public.payouts_to_send()
returns table (payout_id uuid, order_id uuid, amount_pence integer, stripe_account_id text, stripe_payment_intent_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.order_id, p.amount_pence, a.stripe_account_id, o.stripe_payment_intent_id
  from public.payouts p
  join public.orders o on o.id = p.order_id
  join public.payout_accounts a on a.seller_id = p.seller_id
  where p.status = 'pending' and p.release_at <= now() and a.payouts_enabled and o.status = 'placed'
    and not exists (
      select 1 from public.disputes d
      where d.order_id = p.order_id and d.status not in ('partially_refunded', 'withdrawn', 'return_not_booked')
    )
    and not exists (select 1 from public.change_of_mind_returns c where c.order_id = p.order_id and c.status = 'requested')
    and (
      exists (select 1 from public.seller_tax_details t where t.seller_id = p.seller_id)
      or not exists (select 1 from public.seller_tax_prompts tp where tp.seller_id = p.seller_id and tp.payouts_held)
    )
  order by p.release_at
  limit 50;
$$;

revoke execute on function public.tax_year_sales, public.my_tax_status, public.submit_tax_details, public.check_tax_thresholds
  from public, anon, authenticated;
grant execute on function public.my_tax_status, public.submit_tax_details to authenticated;
grant execute on function public.check_tax_thresholds to service_role;
