-- W3: I organise my wardrobe. Pieces can be favourites, archived, and made public one by one (private by default).
-- Public pieces, and their photos, can be seen by anyone the owner hasn't blocked, unless the owner is suspended.
alter table public.wardrobe_pieces
  add column is_favourite boolean not null default false,
  add column is_public boolean not null default false,
  add column archived_at timestamptz,
  add constraint wardrobe_pieces_public_when_saved check (not is_public or status = 'saved');

-- I change only these three, and only on my own pieces. Everything else goes through the checked functions.
grant update (is_favourite, is_public, archived_at) on public.wardrobe_pieces to authenticated;
create policy "People organise their own wardrobe" on public.wardrobe_pieces for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "Public pieces are visible" on public.wardrobe_pieces for select to anon, authenticated
  using (
    is_public and archived_at is null
    and exists (select 1 from public.profiles p where p.id = owner_id and not p.is_suspended and p.deleted_at is null)
    and not public.is_blocked_by(owner_id)
  );
grant select on public.wardrobe_pieces to anon;

-- Photos of public pieces can be viewed too. Checked through the piece, so making it private hides them again.
create function public.is_public_wardrobe_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wardrobe_pieces w
    join public.profiles p on p.id = w.owner_id
    where (w.front_photo_path = p_name or w.back_photo_path = p_name)
      and w.is_public and w.archived_at is null and not p.is_suspended and p.deleted_at is null
      and not public.is_blocked_by(w.owner_id)
  );
$$;
revoke execute on function public.is_public_wardrobe_photo from public;
grant execute on function public.is_public_wardrobe_photo to anon, authenticated;

create policy "Photos of public wardrobe pieces are visible" on storage.objects for select to anon, authenticated
  using (bucket_id = 'wardrobe-photos' and public.is_public_wardrobe_photo(name));
