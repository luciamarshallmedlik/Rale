-- S7: leaving out the tag removes it.
create or replace function public.set_brand_tag(p_listing_id uuid, p_tag text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_tag is not null and p_tag not in ('archive', 'sample', 'unworn_return') then
    raise exception 'Choose Archive, Sample or Unworn return.' using errcode = '22023';
  end if;
  if not coalesce((select is_verified_brand from public.profiles where id = auth.uid()), false) then
    raise exception 'Only verified brands can tag listings.' using errcode = '42501';
  end if;
  update public.listings set brand_tag = p_tag where id = p_listing_id and seller_id = auth.uid() and status <> 'sold';
  if not found then
    raise exception 'You can''t change that listing.' using errcode = 'P0002';
  end if;
end;
$$;
