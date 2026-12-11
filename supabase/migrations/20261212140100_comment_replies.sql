-- P5: the comments insert policy can't read comments itself (Postgres refuses the recursion), so the one level of
-- replies rule asks this function instead.
create function public.can_reply_to(p_parent_id uuid, p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comments
    where id = p_parent_id and post_id = p_post_id and parent_id is null and removed_at is null
  );
$$;

revoke execute on function public.can_reply_to from public, anon;
grant execute on function public.can_reply_to to authenticated;

drop policy "People comment on visible posts as themselves" on public.comments;
create policy "People comment on visible posts as themselves" on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and p.removed_at is null and not public.is_blocked_by(p.author_id))
    and (parent_id is null or public.can_reply_to(parent_id, post_id))
    and not exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_suspended)
  );
