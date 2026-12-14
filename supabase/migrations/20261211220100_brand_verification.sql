-- T4 Brand verification, and S7's brand tags. A brand asks from Settings with its company name, Companies House
-- number and a contact email on the brand's domain. A Moderator checks Companies House and the domain, then
-- approves or rejects with a reason, and the brand is told. Approval makes the account a verified brand (badge,
-- Brands filter, always a business seller). Only verified brands can tag a listing Archive, Sample or Unworn return.
create table public.brand_verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  company_name text not null constraint brand_verification_company_name check (char_length(company_name) between 2 and 160),
  -- 8 digits, or 2 letters and 6 digits (Scotland SC, Northern Ireland NI and others).
  company_number text not null constraint brand_verification_company_number check (company_number ~ '^([0-9]{8}|[A-Z]{2}[0-9]{6})$'),
  contact_email text not null constraint brand_verification_email check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  status text not null default 'pending' constraint brand_verification_status check (status in ('pending', 'approved', 'rejected')),
  decision_reason text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index brand_verification_one_pending on public.brand_verification_requests (user_id) where status = 'pending';

alter table public.brand_verification_requests enable row level security;

create policy "People see their own verification requests"
  on public.brand_verification_requests for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.brand_verification_requests to authenticated;

create function public.request_brand_verification(p_company_name text, p_company_number text, p_contact_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select is_verified_brand from public.profiles where id = auth.uid()) then
    raise exception 'Your account is already a verified brand.' using errcode = '22023';
  end if;
  if exists (select 1 from public.brand_verification_requests where user_id = auth.uid() and status = 'pending') then
    raise exception 'We''re already looking at your request.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Enter the company name.' using errcode = '22023';
  end if;
  if upper(replace(coalesce(p_company_number, ''), ' ', '')) !~ '^([0-9]{8}|[A-Z]{2}[0-9]{6})$' then
    raise exception 'A Companies House number is 8 characters, like 01234567 or SC123456.' using errcode = '22023';
  end if;
  if lower(btrim(coalesce(p_contact_email, ''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter an email address on the brand''s website domain.' using errcode = '22023';
  end if;
  insert into public.brand_verification_requests (user_id, company_name, company_number, contact_email)
  values (auth.uid(), btrim(p_company_name), upper(replace(p_company_number, ' ', '')), lower(btrim(p_contact_email)));
end;
$$;

create function public.brand_verification_queue()
returns table (
  request_id uuid,
  username text,
  display_name text,
  company_name text,
  company_number text,
  contact_email text,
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
  select r.id, p.username, p.display_name, r.company_name, r.company_number, r.contact_email, r.created_at
  from public.brand_verification_requests r
  join public.profiles p on p.id = r.user_id
  where r.status = 'pending'
  order by r.created_at;
end;
$$;

create function public.decide_brand_verification(p_request_id uuid, p_approve boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.brand_verification_requests;
begin
  perform public.require_team_role('moderator');
  perform public.log_admin_action(case when p_approve then 'approve_brand' else 'reject_brand' end, 'brand_verification', p_request_id::text, p_reason);
  update public.brand_verification_requests
  set status = case when p_approve then 'approved' else 'rejected' end, decision_reason = btrim(p_reason), decided_by = auth.uid(), decided_at = now()
  where id = p_request_id and status = 'pending'
  returning * into v_request;
  if not found then
    raise exception 'That request has already been decided.' using errcode = '22023';
  end if;
  if p_approve then
    update public.profiles set is_verified_brand = true, seller_kind = 'business' where id = v_request.user_id;
  end if;
  insert into public.notifications (user_id, kind, note)
  values (v_request.user_id, case when p_approve then 'brand_verification_approved' else 'brand_verification_rejected' end::public.notification_kind, btrim(p_reason));
end;
$$;

-- S7: brand tags.
alter table public.listings add column brand_tag text constraint listings_brand_tag check (brand_tag in ('archive', 'sample', 'unworn_return'));

create function public.set_brand_tag(p_listing_id uuid, p_tag text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_tag is not null and p_tag not in ('archive', 'sample', 'unworn_return') then
    raise exception 'Choose Archive, Sample or Unworn return.' using errcode = '22023';
  end if;
  if not coalesce((select is_verified_brand from public.profiles where id = auth.uid()), false) then
    raise exception 'Only verified brands can tag listings.' using errcode = '42501';
  end if;
  update public.listings set brand_tag = p_tag where id = p_listing_id and seller_id = auth.uid() and status <> 'sold';
  if not found then
    raise exception 'You can''t change that listing.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.request_brand_verification, public.brand_verification_queue, public.decide_brand_verification,
  public.set_brand_tag from public, anon, authenticated;
grant execute on function public.request_brand_verification, public.brand_verification_queue, public.decide_brand_verification,
  public.set_brand_tag to authenticated;
