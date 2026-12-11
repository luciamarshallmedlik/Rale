-- T3 Banned brands. Admins ban a brand with a reason, or lift the ban. A ban hides the brand's live listings at
-- once (the listings policy already leaves out banned brands), stops it being chosen for a listing (S4), and tells
-- each seller whose live listing it hid. Posts aren't affected.
alter table public.brands add column ban_reason text;

create function public.admin_brands(p_search text)
returns table (id bigint, name text, is_banned boolean, ban_reason text, live_listings integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('moderator');
  return query
  select b.id, b.name, b.is_banned, b.ban_reason,
    (select count(*)::integer from public.listings l where l.brand_id = b.id and l.status = 'live')
  from public.brands b
  where coalesce(btrim(p_search), '') = '' or b.name ilike '%' || btrim(p_search) || '%'
  order by b.is_banned desc, b.name
  limit 100;
end;
$$;

create function public.set_brand_ban(p_brand_id bigint, p_banned boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_team_role('admin');
  update public.brands set is_banned = p_banned, ban_reason = case when p_banned then btrim(p_reason) end
  where id = p_brand_id and is_banned <> p_banned;
  if not found then
    raise exception 'That brand is already %.', case when p_banned then 'banned' else 'allowed' end using errcode = '22023';
  end if;
  perform public.log_admin_action(case when p_banned then 'ban_brand' else 'unban_brand' end, 'brand', p_brand_id::text, p_reason);
  if p_banned then
    insert into public.notifications (user_id, kind, listing_id, note)
    select l.seller_id, 'brand_banned', l.id, btrim(p_reason)
    from public.listings l
    where l.brand_id = p_brand_id and l.status = 'live';
  end if;
end;
$$;

revoke execute on function public.admin_brands, public.set_brand_ban from public, anon, authenticated;
grant execute on function public.admin_brands, public.set_brand_ban to authenticated;
