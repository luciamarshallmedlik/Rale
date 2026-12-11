-- T6 follow ups, decided by the founder on 12 Dec 2026:
-- 1. Tax details include the seller's legal first and last name, because HMRC's report needs them. Nobody had
--    given tax details yet, so the columns can be required straight away.
-- 2. Refunds come off sales. A sale counts at what the seller kept: the item price, less a full refund (dispute),
--    a partial refund, or the pieces sent back in a change of mind return. A sale refunded in full no longer counts
--    towards the 30 sales threshold. This applies to both the in app check and the export.
alter table public.seller_tax_details
  add column legal_first_name text not null constraint seller_tax_first_name_length check (char_length(legal_first_name) between 1 and 100),
  add column legal_last_name text not null constraint seller_tax_last_name_length check (char_length(legal_last_name) between 1 and 100);

drop function public.submit_tax_details(text, text, text, text, text);
create function public.submit_tax_details(
  p_first_name text,
  p_last_name text,
  p_kind text,
  p_tax_id text,
  p_address text,
  p_town text,
  p_postcode text
)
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
  if char_length(btrim(coalesce(p_first_name, ''))) not between 1 and 100 or char_length(btrim(coalesce(p_last_name, ''))) not between 1 and 100 then
    raise exception 'Add your first and last name as they appear on official documents.' using errcode = '22023';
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
  insert into public.seller_tax_details (seller_id, legal_first_name, legal_last_name, tax_id_kind, tax_id, address, town, postcode)
  values (auth.uid(), btrim(p_first_name), btrim(p_last_name), p_kind, v_tax_id, btrim(p_address), btrim(p_town), v_postcode)
  on conflict (seller_id) do update
  set legal_first_name = excluded.legal_first_name, legal_last_name = excluded.legal_last_name, tax_id_kind = excluded.tax_id_kind, tax_id = excluded.tax_id, address = excluded.address,
      town = excluded.town, postcode = excluded.postcode, submitted_at = now();
end;
$$;

-- Placed orders between two times, at what each seller kept after refunds. Fully refunded orders are left out.
create function public.kept_sales(p_from timestamptz, p_to timestamptz)
returns table (order_id uuid, seller_id uuid, placed_at timestamptz, kept_pence integer)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.seller_id, o.placed_at, k.kept_pence
  from public.orders o
  left join public.disputes d on d.order_id = o.id
  left join public.change_of_mind_returns c on c.order_id = o.id and c.status = 'refunded'
  cross join lateral (
    select greatest(o.items_pence
      - case when d.status = 'refunded' then o.items_pence when d.status = 'partially_refunded' then coalesce(d.partial_refund_pence, 0) else 0 end
      - coalesce(c.items_pence, 0), 0)::integer as kept_pence
  ) k
  where o.status = 'placed' and o.placed_at >= p_from and o.placed_at < p_to and k.kept_pence > 0;
$$;

create or replace function public.tax_year_sales(p_seller_id uuid)
returns table (sales integer, sales_pence integer)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer, coalesce(sum(k.kept_pence), 0)::integer
  from public.kept_sales(
    make_timestamptz(extract(year from now() at time zone 'Europe/London')::integer, 1, 1, 0, 0, 0, 'Europe/London'),
    'infinity'
  ) k
  where k.seller_id = p_seller_id;
$$;

drop function public.hmrc_report(integer);
create function public.hmrc_report(p_year integer)
returns table (
  seller_id uuid,
  username text,
  display_name text,
  legal_first_name text,
  legal_last_name text,
  date_of_birth date,
  tax_id_kind text,
  tax_id text,
  address text,
  town text,
  postcode text,
  stripe_account_id text,
  sales integer,
  sales_pence integer,
  q1_pence integer,
  q2_pence integer,
  q3_pence integer,
  q4_pence integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('admin');
  if p_year is null or p_year < 2026 or p_year > extract(year from now() at time zone 'Europe/London') then
    raise exception 'Choose a year from 2026 to this year.' using errcode = '22023';
  end if;
  perform public.log_admin_action('export_hmrc_report', 'report', p_year::text, 'Annual HMRC report export');
  return query
  with sold as (
    select k.seller_id, k.kept_pence as items_pence, extract(quarter from k.placed_at at time zone 'Europe/London')::integer as quarter
    from public.kept_sales(make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/London'), make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Europe/London')) k
  ),
  totals as (
    select s.seller_id, count(*)::integer as sales, sum(s.items_pence)::integer as sales_pence,
      coalesce(sum(s.items_pence) filter (where s.quarter = 1), 0)::integer as q1,
      coalesce(sum(s.items_pence) filter (where s.quarter = 2), 0)::integer as q2,
      coalesce(sum(s.items_pence) filter (where s.quarter = 3), 0)::integer as q3,
      coalesce(sum(s.items_pence) filter (where s.quarter = 4), 0)::integer as q4
    from sold s
    group by s.seller_id
  )
  select t.seller_id, p.username, p.display_name, coalesce(d.legal_first_name, ''), coalesce(d.legal_last_name, ''), a.date_of_birth, coalesce(d.tax_id_kind, ''), coalesce(d.tax_id, ''),
    coalesce(d.address, ''), coalesce(d.town, ''), coalesce(d.postcode, ''), coalesce(pa.stripe_account_id, ''), t.sales, t.sales_pence, t.q1, t.q2, t.q3, t.q4
  from totals t
  join public.profiles p on p.id = t.seller_id
  left join public.account_details a on a.user_id = t.seller_id
  left join public.seller_tax_details d on d.seller_id = t.seller_id
  left join public.payout_accounts pa on pa.seller_id = t.seller_id
  where t.sales >= (select value from public.business_rules where key = 'tax_report_sales')
     or t.sales_pence >= (select value from public.business_rules where key = 'tax_report_pence')
  order by t.sales_pence desc;
end;
$$;

revoke execute on function public.submit_tax_details, public.kept_sales, public.hmrc_report from public, anon, authenticated;
grant execute on function public.submit_tax_details, public.hmrc_report to authenticated;
