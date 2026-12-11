-- T1 Report and the moderation queue (T2). People report listings, profiles and messages (posts and comments come
-- in M3). Moderators dismiss a report, remove the content, warn or suspend its owner, and can restore content or
-- an account later. Reporters are told a decision was made; owners are told what happened and why.
alter table public.reports
  alter column message_id drop not null,
  add column listing_id uuid references public.listings (id) on delete cascade,
  add column profile_id uuid references public.profiles (id) on delete cascade,
  add column status text not null default 'open' constraint reports_status check (status in ('open', 'actioned', 'dismissed')),
  add column decided_by uuid references public.profiles (id),
  add column decided_at timestamptz,
  add constraint reports_one_target check (num_nonnulls(message_id, listing_id, profile_id) = 1),
  add constraint reports_listing_once unique (reporter_id, listing_id),
  add constraint reports_profile_once unique (reporter_id, profile_id);

create index reports_open on public.reports (created_at) where status = 'open';

alter table public.notifications
  add column report_id uuid references public.reports (id) on delete cascade,
  add column note text;

alter table public.listings add column removed_at timestamptz;
alter table public.messages add column removed_at timestamptz;

drop policy "Anyone can see listings for sale or sold" on public.listings;
create policy "Anyone can see listings for sale or sold" on public.listings for select to anon, authenticated
using (
  status in ('live', 'sold')
  and removed_at is null
  and exists (select 1 from public.profiles p where p.id = seller_id and not p.is_suspended)
  and exists (select 1 from public.brands b where b.id = brand_id and not b.is_banned)
  and not public.is_blocked_by(seller_id)
);

create or replace function public.checkout_pieces(p_listing_ids uuid[], p_buyer_id uuid)
returns table (
  id uuid,
  seller_id uuid,
  title text,
  price_pence integer,
  delivery_speeds public.delivery_speed[],
  buyable boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    l.seller_id,
    l.title,
    coalesce(public.offer_price(l.id, p_buyer_id, now()), l.price_pence),
    l.delivery_speeds,
    l.status = 'live' and l.removed_at is null and not p.is_suspended and not coalesce(b.is_banned, false)
      and not public.listing_held(l.id, null, p_buyer_id) and not public.blocked_between(l.seller_id, p_buyer_id)
  from public.listings l
  join public.profiles p on p.id = l.seller_id
  left join public.brands b on b.id = l.brand_id
  where l.id = any (p_listing_ids) and l.status <> 'deleted';
$$;

-- Reports a listing or profile someone else owns. Reporting twice keeps the first.
create function public.report_content(p_kind text, p_target_id uuid, p_reason public.report_reason, p_detail text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to continue.' using errcode = '42501';
  end if;
  if p_kind = 'listing' then
    select seller_id into v_owner from public.listings where id = p_target_id and status in ('live', 'sold');
  elsif p_kind = 'profile' then
    select id into v_owner from public.profiles where id = p_target_id and deleted_at is null;
  end if;
  if v_owner is null or v_owner = auth.uid() then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  if char_length(coalesce(p_detail, '')) > 500 then
    raise exception 'Keep the detail to 500 characters.' using errcode = '22023';
  end if;
  insert into public.reports (reporter_id, listing_id, profile_id, reason, detail)
  values (auth.uid(), case when p_kind = 'listing' then p_target_id end, case when p_kind = 'profile' then p_target_id end,
    p_reason, nullif(btrim(p_detail), ''))
  on conflict do nothing;
end;
$$;

-- Who a report's content belongs to.
create function public.report_owner(p_report public.reports)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select seller_id from public.listings where id = p_report.listing_id),
    (select sender_id from public.messages where id = p_report.message_id),
    p_report.profile_id
  );
$$;

-- T2: open reports, oldest first, with what they're about and how many people reported it.
create function public.moderation_queue()
returns table (
  report_id uuid,
  kind text,
  target_id uuid,
  summary text,
  owner_id uuid,
  owner_username text,
  reason public.report_reason,
  detail text,
  reporter_username text,
  reports_on_target integer,
  owner_suspended boolean,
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
  select r.id,
    case when r.listing_id is not null then 'listing' when r.message_id is not null then 'message' else 'profile' end,
    coalesce(r.listing_id, r.message_id, r.profile_id),
    coalesce(
      (select l.title || ', ' || coalesce(l.description, '') from public.listings l where l.id = r.listing_id),
      (select m.body from public.messages m where m.id = r.message_id),
      (select p.display_name || ', ' || p.bio from public.profiles p where p.id = r.profile_id)
    ),
    o.id, o.username, r.reason, r.detail, rp.username,
    (select count(*)::integer from public.reports x
     where x.status = 'open' and (x.listing_id = r.listing_id or x.message_id = r.message_id or x.profile_id = r.profile_id)),
    o.is_suspended,
    r.created_at
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles o on o.id = public.report_owner(r)
  where r.status = 'open'
  order by r.created_at
  limit 100;
end;
$$;

-- T2: a Moderator's decision on a report: dismiss, remove (a listing or message), warn or suspend (the owner).
-- Every open report on the same content is decided together. The reporters are told a decision was made; the
-- owner is told what happened and why.
create function public.decide_report(p_report_id uuid, p_decision text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
  v_owner uuid;
  v_original text;
begin
  perform public.require_team_role('moderator');
  select * into v_report from public.reports where id = p_report_id and status = 'open' for update;
  if not found then
    raise exception 'That report has already been decided.' using errcode = '22023';
  end if;
  if p_decision not in ('dismiss', 'remove', 'warn', 'suspend') then
    raise exception 'Choose dismiss, remove, warn or suspend.' using errcode = '22023';
  end if;
  if p_decision = 'remove' and v_report.profile_id is not null then
    raise exception 'A profile can''t be removed. Warn or suspend the account instead.' using errcode = '22023';
  end if;
  v_owner := public.report_owner(v_report);
  if v_report.message_id is not null then
    select body into v_original from public.messages where id = v_report.message_id;
  end if;
  perform public.log_admin_action('report_' || p_decision,
    case when v_report.listing_id is not null then 'listing' when v_report.message_id is not null then 'message' else 'profile' end,
    coalesce(v_report.listing_id, v_report.message_id, v_report.profile_id)::text, p_reason,
    jsonb_build_object('report_id', v_report.id, 'owner_id', v_owner, 'original_message', v_original));

  if p_decision = 'remove' and v_report.listing_id is not null then
    update public.listings set removed_at = now() where id = v_report.listing_id;
    insert into public.notifications (user_id, kind, listing_id, note) values (v_owner, 'listing_removed', v_report.listing_id, btrim(p_reason));
  elsif p_decision = 'remove' then
    update public.messages set body = 'This message was removed by RALE.', removed_at = now() where id = v_report.message_id;
  elsif p_decision = 'warn' then
    insert into public.notifications (user_id, kind, note) values (v_owner, 'account_warning', btrim(p_reason));
  elsif p_decision = 'suspend' then
    update public.profiles set is_suspended = true where id = v_owner;
    insert into public.notifications (user_id, kind, note) values (v_owner, 'account_suspended', btrim(p_reason));
  end if;

  with decided as (
    update public.reports x
    set status = case when p_decision = 'dismiss' then 'dismissed' else 'actioned' end, decided_by = auth.uid(), decided_at = now()
    where x.status = 'open'
      and (x.id = v_report.id or x.listing_id = v_report.listing_id or x.message_id = v_report.message_id or x.profile_id = v_report.profile_id)
    returning x.id, x.reporter_id
  )
  insert into public.notifications (user_id, kind, report_id) select reporter_id, 'report_decided', id from decided;
end;
$$;

create function public.restore_listing(p_listing_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid;
begin
  perform public.require_team_role('moderator');
  update public.listings set removed_at = null where id = p_listing_id and removed_at is not null returning seller_id into v_seller;
  if v_seller is null then
    raise exception 'That listing isn''t removed.' using errcode = '22023';
  end if;
  perform public.log_admin_action('restore_listing', 'listing', p_listing_id::text, p_reason);
  insert into public.notifications (user_id, kind, listing_id, note) values (v_seller, 'listing_restored', p_listing_id, btrim(p_reason));
end;
$$;

create function public.restore_account(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  update public.profiles set is_suspended = false where id = p_user_id and is_suspended and deleted_at is null;
  if not found then
    raise exception 'That account isn''t suspended.' using errcode = '22023';
  end if;
  perform public.log_admin_action('restore_account', 'profile', p_user_id::text, p_reason);
  insert into public.notifications (user_id, kind, note) values (p_user_id, 'account_restored', btrim(p_reason));
end;
$$;

-- Removed listings and suspended accounts, so a Moderator can restore them.
create function public.moderation_removed()
returns table (kind text, target_id uuid, summary text, owner_username text, since timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select 'listing', l.id, l.title, p.username, l.removed_at
  from public.listings l join public.profiles p on p.id = l.seller_id
  where l.removed_at is not null and l.status <> 'deleted'
  union all
  select 'profile', p.id, p.display_name, p.username, null::timestamptz
  from public.profiles p
  where p.is_suspended and p.deleted_at is null
  order by 5 desc nulls last
  limit 200;
end;
$$;

revoke execute on function public.report_content, public.report_owner, public.moderation_queue, public.decide_report,
  public.restore_listing, public.restore_account, public.moderation_removed from public, anon, authenticated;
grant execute on function public.report_content, public.moderation_queue, public.decide_report, public.restore_listing,
  public.restore_account, public.moderation_removed to authenticated;
