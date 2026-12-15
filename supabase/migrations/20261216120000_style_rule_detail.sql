-- W4: a sentence or two under each rule saying how to wear or shop for it, as in the prototype's rule pages.
-- Claude writes it when suggesting rules; rules I add myself have none. Existing policies cover the new column.
alter table public.style_rules
  add column detail text constraint style_rules_detail_length check (char_length(detail) <= 240);
