-- T2 Admin app and roles. Moderators and Admins are team members; Admins can do everything Moderators can.
-- Every admin action is written to admin_actions, which nobody can edit or delete.
create type public.team_role as enum ('moderator', 'admin');

create table public.team_members (
  user_id uuid primary key references public.profiles (id),
  role public.team_role not null,
  added_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

alter table public.team_members enable row level security;
revoke all on public.team_members from anon, authenticated, service_role;

create table public.admin_actions (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles (id),
  action text not null,
  target_kind text not null,
  target_id text not null,
  reason text not null constraint admin_actions_reason_given check (char_length(btrim(reason)) between 1 and 1000),
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index admin_actions_newest on public.admin_actions (created_at desc);

alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated, service_role;

create function public.refuse_audit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The admin audit log can''t be changed.' using errcode = '42501';
end;
$$;

create trigger admin_actions_append_only before update or delete on public.admin_actions
  for each row execute function public.refuse_audit_change();
create trigger admin_actions_no_truncate before truncate on public.admin_actions
  for each statement execute function public.refuse_audit_change();

-- The signed in person's team role, or null if they aren't on the team.
create function public.my_team_role()
returns public.team_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.team_members where user_id = auth.uid();
$$;

-- Stops anyone below the role needed. Admins pass every check.
create function public.require_team_role(p_role public.team_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.team_members where user_id = auth.uid() and (role = 'admin' or role = p_role)
  ) then
    raise exception 'Only the RALE team can do that.' using errcode = '42501';
  end if;
end;
$$;

create function public.log_admin_action(p_action text, p_target_kind text, p_target_id text, p_reason text, p_details jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason.' using errcode = '22023';
  end if;
  insert into public.admin_actions (actor_id, action, target_kind, target_id, reason, details)
  values (auth.uid(), p_action, p_target_kind, p_target_id, btrim(p_reason), p_details);
end;
$$;

create function public.team_list()
returns table (user_id uuid, username text, display_name text, role public.team_role, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select t.user_id, p.username, p.display_name, t.role, t.created_at
  from public.team_members t join public.profiles p on p.id = t.user_id
  order by t.created_at;
end;
$$;

-- Admins add someone by username or change their role. Nobody changes their own role, so the team always keeps an
-- Admin.
create function public.set_team_member(p_username text, p_role public.team_role, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  perform public.require_team_role('admin');
  select id into v_user_id from public.profiles where username = lower(btrim(p_username)) and deleted_at is null;
  if v_user_id is null then
    raise exception 'There''s no one with that username.' using errcode = '22023';
  end if;
  if v_user_id = auth.uid() then
    raise exception 'You can''t change your own role.' using errcode = '22023';
  end if;
  perform public.log_admin_action('set_team_member', 'profile', v_user_id::text, p_reason, jsonb_build_object('role', p_role));
  insert into public.team_members (user_id, role, added_by) values (v_user_id, p_role, auth.uid())
  on conflict (user_id) do update set role = excluded.role;
end;
$$;

create function public.remove_team_member(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('admin');
  if p_user_id = auth.uid() then
    raise exception 'You can''t remove yourself.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.team_members where user_id = p_user_id) then
    raise exception 'They aren''t on the team.' using errcode = '22023';
  end if;
  perform public.log_admin_action('remove_team_member', 'profile', p_user_id::text, p_reason);
  delete from public.team_members where user_id = p_user_id;
end;
$$;

create function public.audit_log(p_before bigint default null)
returns table (id bigint, actor text, action text, target_kind text, target_id text, reason text, details jsonb, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('admin');
  return query
  select a.id, p.username, a.action, a.target_kind, a.target_id, a.reason, a.details, a.created_at
  from public.admin_actions a join public.profiles p on p.id = a.actor_id
  where p_before is null or a.id < p_before
  order by a.id desc
  limit 100;
end;
$$;

revoke execute on function public.my_team_role, public.require_team_role, public.log_admin_action, public.team_list,
  public.set_team_member, public.remove_team_member, public.audit_log from public, anon, authenticated;
grant execute on function public.my_team_role, public.team_list, public.set_team_member, public.remove_team_member, public.audit_log
  to authenticated;
