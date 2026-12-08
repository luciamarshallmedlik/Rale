-- A3: bio, style tags and profile photo, editable by the profile's owner.

create function public.style_tags_are_valid(tags text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(tags) <= 3
    and coalesce(bool_and(char_length(tag) between 2 and 24 and tag = btrim(tag)), true)
  from unnest(tags) as tag;
$$;

alter table public.profiles
  add column bio text not null default ''
    constraint profiles_bio_length check (char_length(bio) <= 300),
  add column style_tags text[] not null default '{}'
    constraint profiles_style_tags_valid check (public.style_tags_are_valid(style_tags)),
  add column avatar_path text
    constraint profiles_avatar_path_own_folder check (avatar_path is null or avatar_path like id::text || '/%');

create policy "People can edit their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Only these columns can be changed; id and created_at never can.
grant update (username, display_name, bio, style_tags, avatar_path) on public.profiles to authenticated;

-- Profile photos: public to view, each person can only add or remove files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg']);

create policy "People can upload their own profile photo"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Storage needs select alongside delete to remove a file.
create policy "People can see files in their own profile photo folder"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "People can delete their own profile photo"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
