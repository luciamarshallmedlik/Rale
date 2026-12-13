-- W5: saving a post to References with what I like about it (P6) adds a suggested rule for each thing I picked:
-- its colours, its textures, or its shape. They wait under Wardrobe → Rules for me to accept, like the AI's.
-- A rule I already have isn't added twice, and this never stops the post being saved.
create function public.suggest_rules_from_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule record;
begin
  for v_rule in
    select category, body from (values
      ('Colours', case when cardinality(new.colours) > 0 then array_to_string(new.colours, ' and ') end),
      ('Materials', case when cardinality(new.textures) > 0
        then upper(left(array_to_string(new.textures, ' and '), 1)) || lower(substr(array_to_string(new.textures, ' and '), 2)) || ' textures' end),
      ('Styles', case when cardinality(new.shapes) > 0 then 'Pieces that play with the ' || lower(array_to_string(new.shapes, ' and ')) end)
    ) as picked (category, body)
    where body is not null
  loop
    if (select count(*) from public.style_rules where user_id = new.user_id) < 200
       and not exists (
         select 1 from public.style_rules
         where user_id = new.user_id and category = v_rule.category and lower(body) = lower(left(v_rule.body, 80))
       ) then
      insert into public.style_rules (user_id, category, body, status, source)
      values (new.user_id, v_rule.category, left(v_rule.body, 80), 'suggested', 'reference');
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function public.suggest_rules_from_reference from public, anon, authenticated;

create trigger suggest_rules_from_reference after insert on public.saved_posts
  for each row execute function public.suggest_rules_from_reference();
