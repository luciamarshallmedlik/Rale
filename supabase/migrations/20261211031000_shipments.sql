-- O2: the seller confirms a sale by booking a CitySprint collection or choosing to drop the parcel off.
-- Until M4 the courier is a stand-in, so the reference is RALE's own; the rules are placeholders.
create type public.shipment_method as enum ('collection', 'drop_off');

create table public.shipments (
  order_id uuid primary key references public.orders (id) on delete cascade,
  method public.shipment_method not null,
  -- The start of the seller's 2-hour collection window.
  collection_starts_at timestamptz,
  -- The last day the seller can drop the parcel off.
  drop_off_by date,
  -- What the courier scans: shown to the seller as a QR code.
  courier_reference text not null unique constraint shipments_reference_format check (courier_reference ~ '^[A-Z0-9]{6,20}$'),
  created_at timestamptz not null default now(),
  constraint shipments_method_details check (
    (method = 'collection' and collection_starts_at is not null and drop_off_by is null)
    or (method = 'drop_off' and drop_off_by is not null and collection_starts_at is null)
  )
);

alter table public.shipments enable row level security;

create policy "Buyers and sellers see how their order is sent" on public.shipments for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.buyer_id = (select auth.uid()) or o.seller_id = (select auth.uid()))
  ));

revoke all on public.shipments from anon, authenticated, service_role;
grant select on public.shipments to authenticated;

-- What the arrange-delivery function needs to know before it calls the courier. Only the seller's own
-- placed orders count; anything else looks like it doesn't exist.
create function public.delivery_to_arrange(p_order_id uuid, p_seller_id uuid)
returns table (order_number text, delivery_speed public.delivery_speed, confirm_by timestamptz, arranged boolean, collection_postcode text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.order_number, o.delivery_speed, o.confirm_by,
    exists (select 1 from public.shipments s where s.order_id = o.id),
    (select ss.collection_postcode from public.seller_settings ss where ss.seller_id = o.seller_id)
  from public.orders o
  where o.id = p_order_id and o.seller_id = p_seller_id and o.status = 'placed';
$$;

-- Saves how the parcel goes, once, and moves the buyer's arrival date to match. Checked again here,
-- under a lock, because the courier was called in between.
create function public.save_shipment(
  p_order_id uuid,
  p_seller_id uuid,
  p_method public.shipment_method,
  p_collection_starts_at timestamptz,
  p_drop_off_by date,
  p_courier_reference text,
  p_arrives_on date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.seller_id <> p_seller_id or v_order.status <> 'placed' then
    raise exception 'No order % to arrange for this seller', p_order_id using errcode = 'P0002';
  end if;
  if now() > v_order.confirm_by then
    raise exception 'The deadline to confirm order % has passed', p_order_id using errcode = '22023';
  end if;

  insert into public.shipments (order_id, method, collection_starts_at, drop_off_by, courier_reference)
  values (p_order_id, p_method, p_collection_starts_at, p_drop_off_by, p_courier_reference)
  on conflict (order_id) do nothing;
  if found then
    update public.orders set arrives_on = p_arrives_on where id = p_order_id;
  end if;
end;
$$;

revoke execute on function public.delivery_to_arrange, public.save_shipment from public, anon, authenticated;
grant execute on function public.delivery_to_arrange, public.save_shipment to service_role;
