-- P8: new campaigns have no id yet, so it moves last with a default (generated app types can't send a null).
drop function public.save_campaign(uuid, text, text, timestamptz, timestamptz, uuid[], uuid[], text);

create function public.save_campaign(
  p_title text,
  p_image_path text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_listing_ids uuid[],
  p_post_ids uuid[],
  p_reason text,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform public.require_team_role('admin');
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason. It goes in the audit log.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 60 then
    raise exception 'Give the campaign a title of up to 60 characters.' using errcode = '22023';
  end if;
  if p_image_path is null or p_image_path !~ '^[0-9a-f-]+/[\w-]+\.jpg$' then
    raise exception 'Add an image.' using errcode = '22023';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'The end date must be after the start date.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_listing_ids), 0) + coalesce(cardinality(p_post_ids), 0) not between 1 and 60 then
    raise exception 'Link between 1 and 60 pieces or posts.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_listing_ids, '{}')) x(id)
             where not exists (select 1 from public.listings l where l.id = x.id and l.status in ('live', 'sold') and l.removed_at is null)) then
    raise exception 'One of the pieces isn''t for sale any more.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_post_ids, '{}')) x(id)
             where not exists (select 1 from public.posts p where p.id = x.id and p.status = 'published' and p.removed_at is null)) then
    raise exception 'One of the posts isn''t published.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.campaigns (title, image_path, starts_at, ends_at, created_by)
    values (btrim(p_title), p_image_path, p_starts_at, p_ends_at, auth.uid())
    returning id into v_id;
  else
    update public.campaigns set title = btrim(p_title), image_path = p_image_path, starts_at = p_starts_at, ends_at = p_ends_at
    where id = v_id;
    if not found then
      raise exception 'Not found' using errcode = 'P0002';
    end if;
    delete from public.campaign_items where campaign_id = v_id;
  end if;

  insert into public.campaign_items (campaign_id, position, listing_id, post_id)
  select v_id, (row_number() over () - 1)::smallint, item.listing_id, item.post_id
  from (
    select x.id as listing_id, null::uuid as post_id, x.n from unnest(coalesce(p_listing_ids, '{}')) with ordinality x(id, n)
    union all
    select null, x.id, 1000 + x.n from unnest(coalesce(p_post_ids, '{}')) with ordinality x(id, n)
    order by n
  ) item;

  perform public.log_admin_action(case when p_id is null then 'campaign_created' else 'campaign_changed' end, 'campaign', v_id::text, p_reason,
    jsonb_build_object('title', btrim(p_title), 'starts_at', p_starts_at, 'ends_at', p_ends_at));
  return v_id;
end;
$$;

revoke execute on function public.save_campaign from public, anon;
grant execute on function public.save_campaign to authenticated;
