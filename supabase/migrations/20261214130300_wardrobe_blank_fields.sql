-- W2: when saving a piece, a blank category or pattern counts as not chosen yet, rather than as a choice off the list.
-- W2: I check a draft piece, change anything, and save it to my wardrobe (or keep editing a saved one).
create or replace function public.save_wardrobe_piece(p_piece_id uuid, p_category text, p_colours text[], p_fabric text, p_pattern text, p_brand_id bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category text := nullif(btrim(p_category), '');
  v_pattern text := nullif(btrim(p_pattern), '');
  v_problem text := public.wardrobe_details_problem(v_category, p_colours, v_pattern, p_brand_id);
begin
  if v_category is null then
    raise exception 'Choose a category.' using errcode = '22023';
  end if;
  if v_problem is not null then
    raise exception '%', v_problem using errcode = '22023';
  end if;
  if char_length(coalesce(p_fabric, '')) > 60 then
    raise exception 'Keep the fabric to 60 characters.' using errcode = '22023';
  end if;
  update public.wardrobe_pieces
  set status = 'saved', category = v_category, colours = coalesce(p_colours, '{}'), fabric = nullif(btrim(p_fabric), ''),
      pattern = v_pattern, brand_id = p_brand_id,
      ai_status = case when ai_status in ('pending', 'drafting') then 'failed' else ai_status end
  where id = p_piece_id and owner_id = auth.uid();
  if not found then
    raise exception 'That piece has gone.' using errcode = '22023';
  end if;
end;
$$;

