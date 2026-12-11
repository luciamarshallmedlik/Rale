-- Lets the app pass only the listing or only the order when starting a conversation.
create or replace function public.start_conversation(p_listing_id uuid default null, p_order_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_buyer uuid;
  v_seller uuid;
  v_id uuid;
begin
  if (p_listing_id is null) = (p_order_id is null) then
    raise exception 'Choose a listing or an order' using errcode = '22023';
  end if;
  if p_listing_id is not null then
    select id into v_id from public.conversations where listing_id = p_listing_id and buyer_id = v_me;
    if found then
      return v_id;
    end if;
    select seller_id into v_seller from public.listings where id = p_listing_id and status = 'live';
    if not found or v_seller = v_me then
      raise exception 'You can only ask about a piece that is on sale and not yours.' using errcode = '22023';
    end if;
    v_buyer := v_me;
  else
    select id into v_id from public.conversations where order_id = p_order_id and (buyer_id = v_me or seller_id = v_me);
    if found then
      return v_id;
    end if;
    select buyer_id, seller_id into v_buyer, v_seller from public.orders
    where id = p_order_id and (buyer_id = v_me or seller_id = v_me) and status not in ('awaiting_payment', 'expired', 'payment_failed');
    if not found then
      raise exception 'Order not found' using errcode = 'P0002';
    end if;
  end if;
  if public.blocked_between(v_buyer, v_seller) then
    raise exception 'You can''t message this person.' using errcode = '42501';
  end if;
  insert into public.conversations (listing_id, order_id, buyer_id, seller_id)
  values (p_listing_id, p_order_id, v_buyer, v_seller)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.conversations
    where (listing_id = p_listing_id and buyer_id = v_buyer) or order_id = p_order_id;
  end if;
  return v_id;
end;
$$;
