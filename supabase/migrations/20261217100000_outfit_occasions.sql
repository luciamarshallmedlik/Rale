-- W9: an outfit can belong to one of my occasions, so Wardrobe → Outfits can be sorted like the Shop.
-- Deleting the occasion keeps the outfit, under All.
alter table public.outfits add column occasion_id uuid references public.occasions (id) on delete set null;
create index outfits_occasion on public.outfits (occasion_id);

-- Only my own occasions.
drop policy "People make their own outfits" on public.outfits;
create policy "People make their own outfits" on public.outfits for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (occasion_id is null or exists (select 1 from public.occasions o where o.id = occasion_id and o.user_id = (select auth.uid())))
  );

-- save_outfit takes the occasion too. Still runs with the caller's own rights, so the rules above decide.
drop function public.save_outfit(uuid[], uuid[]);
create function public.save_outfit(p_wardrobe_piece_ids uuid[], p_listing_ids uuid[], p_occasion_id uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_outfit uuid;
  v_pieces uuid[] := coalesce(p_wardrobe_piece_ids, '{}');
  v_listings uuid[] := coalesce(p_listing_ids, '{}');
  v_count integer := cardinality(coalesce(p_wardrobe_piece_ids, '{}')) + cardinality(coalesce(p_listing_ids, '{}'));
begin
  if v_count not between 2 and 4 then
    raise exception 'An outfit has 2 to 4 pieces' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(v_pieces) x) <> cardinality(v_pieces)
     or (select count(distinct x) from unnest(v_listings) x) <> cardinality(v_listings) then
    raise exception 'Each piece goes in an outfit once' using errcode = '22023';
  end if;

  insert into public.outfits (occasion_id) values (p_occasion_id) returning id into v_outfit;
  insert into public.outfit_items (outfit_id, position, wardrobe_piece_id)
    select v_outfit, (n - 1)::smallint, id from unnest(v_pieces) with ordinality as x(id, n);
  insert into public.outfit_items (outfit_id, position, listing_id)
    select v_outfit, (cardinality(v_pieces) + n - 1)::smallint, id from unnest(v_listings) with ordinality as x(id, n);
  return v_outfit;
end;
$$;

revoke execute on function public.save_outfit(uuid[], uuid[], uuid) from public, anon;
grant execute on function public.save_outfit(uuid[], uuid[], uuid) to authenticated;
