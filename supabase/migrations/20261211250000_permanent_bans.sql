-- T2: Admins ban an account permanently, with a reason. The account is suspended for good (its listings and profile
-- are hidden, as for a suspension) and the admin-accounts function blocks the login. A ban can't be undone in the
-- admin app. Orders already placed carry on, so buyers get their pieces and the seller is paid what they're owed.
alter table public.profiles add column banned_at timestamptz;

create function public.record_account_ban(p_user_id uuid, p_admin_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.team_role_of(p_admin_id) is distinct from 'admin' then
    raise exception 'Only Admins ban accounts.' using errcode = '42501';
  end if;
  if p_user_id = p_admin_id then
    raise exception 'You can''t ban your own account.' using errcode = '22023';
  end if;
  if exists (select 1 from public.team_members where user_id = p_user_id) then
    raise exception 'Remove them from the team first.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id and deleted_at is null) then
    raise exception 'That account doesn''t exist.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.profiles where id = p_user_id and banned_at is not null) then
    return;
  end if;
  perform public.log_admin_action_by(p_admin_id, 'ban_account', 'profile', p_user_id::text, p_reason, '{}');
  update public.profiles set is_suspended = true, banned_at = now() where id = p_user_id;
end;
$$;

create or replace function public.restore_account(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  update public.profiles set is_suspended = false where id = p_user_id and is_suspended and deleted_at is null and banned_at is null;
  if not found then
    raise exception 'That account isn''t suspended, or it''s banned for good.' using errcode = '22023';
  end if;
  perform public.log_admin_action('restore_account', 'profile', p_user_id::text, p_reason);
  insert into public.notifications (user_id, kind, note) values (p_user_id, 'account_restored', btrim(p_reason));
end;
$$;

drop function public.moderation_removed();
create function public.moderation_removed()
returns table (kind text, target_id uuid, summary text, owner_username text, since timestamptz, banned boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select 'listing', l.id, l.title, p.username, l.removed_at, false
  from public.listings l join public.profiles p on p.id = l.seller_id
  where l.removed_at is not null and l.status <> 'deleted'
  union all
  select 'profile', p.id, p.display_name, p.username, p.banned_at, p.banned_at is not null
  from public.profiles p
  where p.is_suspended and p.deleted_at is null
  order by 5 desc nulls last
  limit 200;
end;
$$;

revoke execute on function public.record_account_ban, public.moderation_removed from public, anon, authenticated;
grant execute on function public.moderation_removed to authenticated;
grant execute on function public.record_account_ban to service_role;
