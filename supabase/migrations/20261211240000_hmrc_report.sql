-- T6 HMRC reporting data: Admins export the annual report of sellers who reached HMRC's threshold in a calendar
-- year (London time). Sales are counted as for the in app check (placed orders, item prices), with totals for each
-- quarter. Every export is in the audit log, because it holds private tax details.
create function public.hmrc_report(p_year integer)
returns table (
  seller_id uuid,
  username text,
  display_name text,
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
    select o.seller_id, o.items_pence, extract(quarter from o.placed_at at time zone 'Europe/London')::integer as quarter
    from public.orders o
    where o.status = 'placed' and extract(year from o.placed_at at time zone 'Europe/London') = p_year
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
  select t.seller_id, p.username, p.display_name, a.date_of_birth, d.tax_id_kind, d.tax_id, d.address, d.town, d.postcode,
    pa.stripe_account_id, t.sales, t.sales_pence, t.q1, t.q2, t.q3, t.q4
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

revoke execute on function public.hmrc_report from public, anon, authenticated;
grant execute on function public.hmrc_report to authenticated;
