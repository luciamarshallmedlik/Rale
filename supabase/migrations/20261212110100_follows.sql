-- P4 Follow. Anyone can follow or unfollow anyone they haven't blocked (or been blocked by). The person followed is
-- told, once a day at most per follower, so following and unfollowing can't be used to spam them. Blocking someone
-- removes follows both ways. Who follows whom is public, like most social apps.
alter table public.notifications add column actor_id uuid references public.profiles (id) on delete cascade;

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint follows_not_self check (follower_id <> followed_id)
);

create index follows_followed on public.follows (followed_id);

alter table public.follows enable row level security;

create policy "Follows are public"
  on public.follows for select to anon, authenticated
  using (true);

create policy "People follow as themselves, not across a block"
  on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and not public.is_blocked_by(followed_id)
    and not exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = followed_id)
    and exists (select 1 from public.profiles p where p.id = followed_id and not p.is_suspended and p.deleted_at is null)
  );

create policy "People unfollow as themselves"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

grant select on public.follows to anon, authenticated;
grant insert (follower_id, followed_id), delete on public.follows to authenticated;

create function public.notify_new_follower()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.notifications
    where user_id = new.followed_id and kind = 'new_follower' and actor_id = new.follower_id and created_at > now() - interval '1 day'
  ) then
    insert into public.notifications (user_id, kind, actor_id) values (new.followed_id, 'new_follower', new.follower_id);
  end if;
  return null;
end;
$$;

create trigger follows_notify after insert on public.follows
  for each row execute function public.notify_new_follower();

create function public.unfollow_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followed_id = new.blocked_id) or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  return null;
end;
$$;

create trigger blocks_unfollow after insert on public.blocks
  for each row execute function public.unfollow_on_block();

revoke execute on function public.notify_new_follower, public.unfollow_on_block from public, anon, authenticated;
