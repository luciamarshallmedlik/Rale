-- M2 Messages, with blocking (part of A7) and reporting messages (part of T1).
-- Every conversation is about a listing (a buyer asking its seller) or an order (its buyer and seller).
-- There are no profile to profile messages.

-- A7, the part needed now: blocking stops messages both ways and stops offers. Hiding profiles and
-- listings, and the blocked accounts list in Settings, come with A7.
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;

create policy "People see who they've blocked" on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

revoke all on public.blocks from anon, authenticated, service_role;
grant select on public.blocks to authenticated;

create function public.blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings (id) on delete cascade,
  order_id uuid references public.orders (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  constraint conversations_about_one_thing check ((listing_id is null) <> (order_id is null)),
  constraint conversations_not_self check (buyer_id <> seller_id),
  constraint conversations_one_per_listing_buyer unique (listing_id, buyer_id),
  constraint conversations_one_per_order unique (order_id)
);

create index conversations_buyer on public.conversations (buyer_id, last_message_at desc);
create index conversations_seller on public.conversations (seller_id, last_message_at desc);

alter table public.conversations enable row level security;

create policy "People see their own conversations" on public.conversations for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));

revoke all on public.conversations from anon, authenticated, service_role;
grant select on public.conversations to authenticated;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null constraint messages_body_length check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index messages_conversation on public.messages (conversation_id, created_at);

alter table public.messages enable row level security;

create policy "People see messages in their own conversations" on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (c.buyer_id = (select auth.uid()) or c.seller_id = (select auth.uid()))
  ));

revoke all on public.messages from anon, authenticated, service_role;
grant select on public.messages to authenticated;

-- New messages reach an open conversation straight away (Supabase Realtime, which keeps to the policy above).
alter publication supabase_realtime add table public.messages;

-- T1, the part needed now: reporting a message. The moderation queue that reads these comes with T2.
create type public.report_reason as enum ('spam_or_scam', 'abusive', 'paying_outside_rale', 'something_else');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  reason public.report_reason not null,
  detail text constraint reports_detail_length check (char_length(detail) <= 500),
  created_at timestamptz not null default now(),
  constraint reports_once unique (reporter_id, message_id)
);

alter table public.reports enable row level security;

create policy "People see their own reports" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

revoke all on public.reports from anon, authenticated, service_role;
grant select on public.reports to authenticated;

-- Opens the conversation about a listing (for a buyer) or an order (for its buyer or seller), or returns
-- the one that already exists.
create function public.start_conversation(p_listing_id uuid, p_order_id uuid)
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

create function public.send_message(p_conversation_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_conversation public.conversations;
  v_id uuid;
begin
  select * into v_conversation from public.conversations
  where id = p_conversation_id and (buyer_id = v_me or seller_id = v_me);
  if not found then
    raise exception 'Conversation not found' using errcode = 'P0002';
  end if;
  if public.blocked_between(v_conversation.buyer_id, v_conversation.seller_id) then
    raise exception 'You can''t message this person.' using errcode = '42501';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then
    raise exception 'Messages can be up to 1,000 characters.' using errcode = '22023';
  end if;
  insert into public.messages (conversation_id, sender_id, body) values (p_conversation_id, v_me, btrim(p_body))
  returning id into v_id;
  update public.conversations set last_message_at = now() where id = p_conversation_id;
  return v_id;
end;
$$;

-- Marks the other person's messages in a conversation as read.
create function public.mark_conversation_read(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.messages m set read_at = now()
  from public.conversations c
  where m.conversation_id = p_conversation_id and c.id = m.conversation_id
    and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
    and m.sender_id <> auth.uid() and m.read_at is null;
$$;

create function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id = auth.uid() or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Choose someone else to block.' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_user_id) on conflict do nothing;
end;
$$;

create function public.unblock_user(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_user_id;
$$;

-- Reports a message someone else sent in one of my conversations. Reporting twice keeps the first.
create function public.report_message(p_message_id uuid, p_reason public.report_reason, p_detail text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = p_message_id and m.sender_id <> auth.uid() and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
  ) then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  if char_length(p_detail) > 500 then
    raise exception 'Keep the detail to 500 characters.' using errcode = '22023';
  end if;
  insert into public.reports (reporter_id, message_id, reason, detail)
  values (auth.uid(), p_message_id, p_reason, nullif(btrim(p_detail), ''))
  on conflict (reporter_id, message_id) do nothing;
end;
$$;

-- A buyer makes an offer. Returns what happened, and the offer when one was made. Now refused between
-- people where either has blocked the other.
create or replace function public.make_offer(p_listing_id uuid, p_buyer_id uuid, p_amount_pence integer)
returns table (outcome text, offer_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
  v_buyable boolean;
  v_offer_id uuid;
begin
  -- Locked, so an offer and an acceptance on the same piece happen one after the other.
  select * into v_listing from public.listings where id = p_listing_id for update;
  select c.buyable into v_buyable from public.checkout_pieces(array[p_listing_id], p_buyer_id) c;
  if not found or not coalesce(v_buyable, false) then
    return query select 'unavailable', null::uuid;
    return;
  end if;
  if v_listing.seller_id = p_buyer_id then
    return query select 'own_listing', null::uuid;
    return;
  end if;
  if public.blocked_between(v_listing.seller_id, p_buyer_id) then
    return query select 'blocked', null::uuid;
    return;
  end if;
  if p_amount_pence >= v_listing.price_pence then
    return query select 'not_below_price', null::uuid;
    return;
  end if;
  if p_amount_pence < coalesce((select lowest_offer_pence from public.listing_offer_floors where listing_id = p_listing_id), 100) then
    return query select 'too_low', null::uuid;
    return;
  end if;
  if exists (
    select 1 from public.offers
    where listing_id = p_listing_id and buyer_id = p_buyer_id
      and ((status in ('pending', 'countered') and expires_at > now()) or (status = 'accepted' and hold_until > now()))
  ) then
    return query select 'already_open', null::uuid;
    return;
  end if;

  insert into public.offers (listing_id, buyer_id, seller_id, amount_pence, expires_at)
  values (p_listing_id, p_buyer_id, v_listing.seller_id, p_amount_pence,
    now() + make_interval(hours => (select value from public.business_rules where key = 'offer_expiry_hours')))
  returning id into v_offer_id;
  insert into public.notifications (user_id, kind, offer_id) values (v_listing.seller_id, 'offer', v_offer_id);
  return query select 'made', v_offer_id;
end;
$$;


revoke execute on function public.blocked_between from public, anon, authenticated;
revoke execute on function public.start_conversation, public.send_message, public.mark_conversation_read, public.block_user,
  public.unblock_user, public.report_message from public, anon;
grant execute on function public.start_conversation, public.send_message, public.mark_conversation_read, public.block_user,
  public.unblock_user, public.report_message to authenticated;
