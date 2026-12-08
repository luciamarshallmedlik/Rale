-- A1: profiles and private account details.
-- Rows are only created through complete_sign_up(), which enforces the
-- 18+ rule, username rules and terms acceptance on the server.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_.]{3,30}$'),
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 50),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are visible to everyone"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Kept apart from profiles because profiles are public.
create table public.account_details (
  user_id uuid primary key references auth.users (id) on delete cascade,
  date_of_birth date not null,
  terms_accepted_at timestamptz not null
);

alter table public.account_details enable row level security;

create policy "People can see their own account details"
  on public.account_details for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Returns 'created', 'under_18' (the account has been deleted),
-- or raises an error the app shows to the user.
create function public.complete_sign_up(
  p_username text,
  p_display_name text,
  p_date_of_birth date,
  p_accepted_terms boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_username text := lower(btrim(p_username));
  v_display_name text := btrim(p_display_name);
begin
  if v_user_id is null then
    raise exception 'You need to be signed in to finish creating your account.'
      using errcode = '28000';
  end if;

  if exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'Your account is already set up.'
      using errcode = '23505';
  end if;

  if p_date_of_birth is null
     or p_date_of_birth > current_date
     or p_date_of_birth < date '1900-01-01' then
    raise exception 'Enter a valid date of birth.'
      using errcode = '22023';
  end if;

  if p_date_of_birth > (current_date - interval '18 years')::date then
    delete from auth.users where id = v_user_id;
    return 'under_18';
  end if;

  if p_accepted_terms is distinct from true then
    raise exception 'You need to accept the Terms and Privacy policy.'
      using errcode = '22023';
  end if;

  if v_username !~ '^[a-z0-9_.]{3,30}$' then
    raise exception 'Usernames are 3 to 30 characters: letters, numbers, full stops and underscores.'
      using errcode = '22023';
  end if;

  if char_length(coalesce(v_display_name, '')) not between 1 and 50 then
    raise exception 'Enter a display name of up to 50 characters.'
      using errcode = '22023';
  end if;

  if exists (select 1 from public.profiles where username = v_username) then
    raise exception 'That username is taken.'
      using errcode = '23505';
  end if;

  insert into public.profiles (id, username, display_name)
  values (v_user_id, v_username, v_display_name);

  insert into public.account_details (user_id, date_of_birth, terms_accepted_at)
  values (v_user_id, p_date_of_birth, now());

  return 'created';
end;
$$;

-- Explicit grants: nothing is writable from the app directly.
revoke all on public.profiles, public.account_details from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant select on public.account_details to authenticated;

revoke execute on function public.complete_sign_up(text, text, date, boolean) from public, anon;
grant execute on function public.complete_sign_up(text, text, date, boolean) to authenticated;
