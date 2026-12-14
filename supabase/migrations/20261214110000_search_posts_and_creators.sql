-- D2 (from M2) and P2: search covers posts and creators. Posts match on their title, caption, text, guide sections,
-- style tags and author. Who sees which post is left to the posts policy (security invoker). Creators are people
-- with a published post, most followed first; with no words, these are the popular creators.

-- Turns what someone typed into a safe "contains" pattern: % and _ are matched as themselves.
create function public.contains_pattern(p_words text)
returns text
language sql
immutable
set search_path = ''
as $$
  select '%' || replace(replace(replace(btrim(p_words), '\', '\\'), '%', '\%'), '_', '\_') || '%';
$$;

create function public.search_posts(p_query text)
returns setof uuid
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_pattern text := public.contains_pattern(p_query);
begin
  if char_length(btrim(coalesce(p_query, ''))) not between 1 and 100 then
    raise exception 'Search for up to 100 characters.' using errcode = '22023';
  end if;
  return query
    select p.id from public.posts p
    join public.profiles a on a.id = p.author_id
    where p.status = 'published' and p.removed_at is null
      and (
        p.title ilike v_pattern or p.caption ilike v_pattern or p.body ilike v_pattern
        or a.display_name ilike v_pattern or a.username ilike v_pattern
        or exists (select 1 from unnest(p.style_tags) tag where tag ilike v_pattern)
        or exists (select 1 from public.guide_sections g where g.post_id = p.id and (g.heading ilike v_pattern or g.body ilike v_pattern))
      )
    order by (p.title ilike v_pattern) desc, p.published_at desc
    limit 60;
end;
$$;

create function public.find_creators(p_query text default null)
returns table (id uuid, username text, display_name text, avatar_path text, style_tags text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_words text := btrim(coalesce(p_query, ''));
  v_pattern text := public.contains_pattern(coalesce(p_query, ''));
begin
  if char_length(v_words) > 100 then
    raise exception 'Search for up to 100 characters.' using errcode = '22023';
  end if;
  return query
    select pr.id, pr.username, pr.display_name, pr.avatar_path, pr.style_tags
    from public.profiles pr
    where not pr.is_suspended and pr.deleted_at is null
      and pr.id is distinct from auth.uid()
      and not public.is_blocked_by(pr.id)
      and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = pr.id)
      and exists (select 1 from public.posts p where p.author_id = pr.id and p.status = 'published' and p.removed_at is null)
      and (
        v_words = '' or pr.display_name ilike v_pattern or pr.username ilike v_pattern
        or exists (select 1 from unnest(pr.style_tags) tag where tag ilike v_pattern)
      )
    order by (select count(*) from public.follows f where f.followed_id = pr.id) desc, pr.display_name
    limit 20;
end;
$$;

revoke execute on function public.search_posts, public.find_creators from public;
grant execute on function public.search_posts, public.find_creators to anon, authenticated;
