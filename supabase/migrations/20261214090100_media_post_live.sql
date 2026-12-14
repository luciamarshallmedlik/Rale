-- P1: a video or audio post goes live a few minutes after posting, so its author is told in their inbox.
create function public.notify_media_post_live(p_post_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, post_id)
  select p.author_id, 'post_published', p.id from public.posts p
  where p.id = p_post_id and p.status = 'published'
    and not exists (select 1 from public.notifications n where n.post_id = p.id and n.kind = 'post_published');
$$;

revoke execute on function public.notify_media_post_live from public, anon, authenticated;
grant execute on function public.notify_media_post_live to service_role;
