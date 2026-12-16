-- P7: what kinds of post (images, shorts, audio and so on) I engage with, so For you can mix kinds with a slight tilt
-- towards the ones I like. Counts posts I liked or saved, and posts I skipped quickly. Only my own rows: the tables'
-- own policies apply, as with my_taste.
create function public.my_kind_taste()
returns table (kind text, signal text, n integer)
language sql
stable
security invoker
set search_path = ''
as $$
  with signals as (
    select p.kind::text as kind, 'liked' as signal
    from public.post_likes l join public.posts p on p.id = l.post_id
    where l.user_id = auth.uid()
    union all
    select p.kind::text, 'saved'
    from public.saved_posts s join public.posts p on p.id = s.post_id
    where s.user_id = auth.uid()
    union all
    select p.kind::text, 'skipped'
    from public.quick_skips q join public.posts p on p.id = q.post_id
    where q.user_id = auth.uid()
  )
  select kind, signal, count(*)::integer from signals group by kind, signal;
$$;

revoke execute on function public.my_kind_taste from public, anon;
grant execute on function public.my_kind_taste to authenticated;
