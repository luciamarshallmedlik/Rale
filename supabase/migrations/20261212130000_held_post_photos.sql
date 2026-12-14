-- T2 and P3: the photos of a held post, for the team member reviewing it. The posts function signs short lived
-- links to them, and copies them to the public bucket before an approved post is published.
create function public.held_post_photos(p_report_id uuid, p_moderator_id uuid)
returns table (post_id uuid, path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.team_role_of(p_moderator_id) is null then
    raise exception 'Only the team can review posts.' using errcode = '42501';
  end if;
  return query
  select r.post_id, m.path
  from public.reports r
  join public.post_media m on m.post_id = r.post_id
  where r.id = p_report_id and r.reason = 'failed_automated_check'
  order by m.position;
end;
$$;

revoke execute on function public.held_post_photos from public, anon, authenticated;
grant execute on function public.held_post_photos to service_role;
