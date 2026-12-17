-- W9: I can share an outfit on my creator page. Outfits stay private until I share them.
-- A shared outfit is seen by the same people who can see my public pieces: anyone I haven't blocked,
-- unless I'm suspended or my account is deleted.
alter table public.outfits add column is_public boolean not null default false;

create policy "Shared outfits are visible" on public.outfits for select to anon, authenticated
  using (
    is_public
    and exists (select 1 from public.profiles p where p.id = owner_id and not p.is_suspended and p.deleted_at is null)
    and not public.is_blocked_by(owner_id)
  );
grant select on public.outfits to anon;

create policy "Shared outfits' pieces are visible" on public.outfit_items for select to anon, authenticated
  using (exists (select 1 from public.outfits o where o.id = outfit_id));
grant select on public.outfit_items to anon;

-- Sharing an outfit also makes its pieces from my wardrobe public, so everyone sees the whole outfit.
-- Runs with my own rights, so I can only change my own outfit and pieces.
create function public.set_outfit_public(p_outfit_id uuid, p_public boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.outfits set is_public = p_public where id = p_outfit_id and owner_id = (select auth.uid());
  if not found then
    raise exception 'Outfit not found' using errcode = 'P0002';
  end if;
  if p_public then
    update public.wardrobe_pieces w set is_public = true
      from public.outfit_items i
      where i.outfit_id = p_outfit_id and i.wardrobe_piece_id = w.id and w.owner_id = (select auth.uid());
  end if;
end;
$$;

grant update (is_public) on public.outfits to authenticated;
create policy "People share their own outfits" on public.outfits for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke execute on function public.set_outfit_public(uuid, boolean) from public, anon;
grant execute on function public.set_outfit_public(uuid, boolean) to authenticated;
