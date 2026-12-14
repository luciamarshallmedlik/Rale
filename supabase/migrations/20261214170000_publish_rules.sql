-- W6: my rules are private until I choose to publish them on my profile. Once published, anyone I haven't blocked
-- can see my accepted rules (never suggestions), unless my account is suspended or deleted.
alter table public.profiles add column rules_public boolean not null default false;
grant update (rules_public) on public.profiles to authenticated;

create policy "Published rules are visible" on public.style_rules for select to anon, authenticated
  using (
    status = 'accepted'
    and exists (
      select 1 from public.profiles p
      where p.id = user_id and p.rules_public and not p.is_suspended and p.deleted_at is null
    )
    and not public.is_blocked_by(user_id)
  );
grant select on public.style_rules to anon;
