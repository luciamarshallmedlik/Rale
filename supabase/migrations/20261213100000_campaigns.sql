-- P8 Campaigns. Admins pin a campaign (title, image, linked listings or posts, start and end) to the top of Home and
-- Inspiration. Everyone sees campaigns that are running; Admins see them all. Changes go in the audit log.
-- Whether I'm an Admin, for policies. It only ever answers about the person asking.
create function public.i_am_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.team_members where user_id = auth.uid() and role = 'admin');
$$;

revoke execute on function public.i_am_admin from public;
grant execute on function public.i_am_admin to anon, authenticated;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null constraint campaigns_title_length check (char_length(btrim(title)) between 1 and 60),
  image_path text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint campaigns_dates check (ends_at > starts_at)
);

create index campaigns_running on public.campaigns (starts_at desc, ends_at);

create table public.campaign_items (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  position smallint not null constraint campaign_items_position check (position between 0 and 59),
  listing_id uuid references public.listings (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  primary key (campaign_id, position),
  constraint campaign_items_one_target check (num_nonnulls(listing_id, post_id) = 1)
);

alter table public.campaigns enable row level security;
alter table public.campaign_items enable row level security;

create policy "Running campaigns are public; Admins see all" on public.campaigns for select to anon, authenticated
  using ((starts_at <= now() and ends_at > now()) or public.i_am_admin());

create policy "Campaign items follow their campaign" on public.campaign_items for select to anon, authenticated
  using (exists (select 1 from public.campaigns c where c.id = campaign_id));

grant select on public.campaigns, public.campaign_items to anon, authenticated;

-- Creates a campaign, or replaces one's details and items. Linked listings must be for sale or sold, and posts
-- published. Returns the campaign's id.
create function public.save_campaign(
  p_id uuid,
  p_title text,
  p_image_path text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_listing_ids uuid[],
  p_post_ids uuid[],
  p_reason text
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

create function public.delete_campaign(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  perform public.require_team_role('admin');
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason. It goes in the audit log.' using errcode = '22023';
  end if;
  delete from public.campaigns where id = p_id returning title into v_title;
  if v_title is null then
    raise exception 'Not found' using errcode = 'P0002';
  end if;
  perform public.log_admin_action('campaign_deleted', 'campaign', p_id::text, p_reason, jsonb_build_object('title', v_title));
end;
$$;

revoke execute on function public.save_campaign, public.delete_campaign from public, anon;
grant execute on function public.save_campaign, public.delete_campaign to authenticated;

-- Campaign images: public to view; only Admins upload, into their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-images', 'campaign-images', true, 2097152, array['image/jpeg']);

create policy "Admins upload campaign images" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campaign-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.i_am_admin()
  );
