-- N1: emails. Only for what the SPEC lists: order confirmation and receipt, sales and requests for the seller (O1),
-- delivery problems, refunds, dispute decisions and payouts. Each is queued here once and sent by the send-emails
-- function every minute, which retries a failure up to 5 times. Server only: nobody in the app can read it.
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null constraint email_outbox_kind check (kind in (
    'receipt', 'sale', 'request', 'delivery_failed', 'order_cancelled', 'dispute_refunded', 'return_refunded',
    'change_of_mind_refunded', 'dispute_decided', 'payout_sent'
  )),
  order_id uuid not null references public.orders (id) on delete cascade,
  note text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text,
  constraint email_outbox_once unique (user_id, kind, order_id)
);

create index email_outbox_unsent on public.email_outbox (created_at) where sent_at is null;

alter table public.email_outbox enable row level security;

revoke all on public.email_outbox from public, anon, authenticated, service_role;
grant select (id, user_id, kind, order_id, note, attempts, sent_at), update (sent_at, attempts, last_error)
  on public.email_outbox to service_role;

-- Each notification that has an email queues it. A muted notification is never stored, but none of these can be muted.
create function public.queue_notification_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.order_id is not null and new.kind::text in (
    'sale', 'request', 'delivery_failed', 'order_cancelled', 'dispute_refunded', 'return_refunded',
    'change_of_mind_refunded', 'dispute_decided', 'payout_sent'
  ) then
    insert into public.email_outbox (user_id, kind, order_id, note)
    values (new.user_id, new.kind::text, new.order_id, new.note)
    on conflict on constraint email_outbox_once do nothing;
  end if;
  return new;
end;
$$;

create trigger notifications_queue_email after insert on public.notifications
  for each row execute function public.queue_notification_email();

-- The buyer's confirmation and receipt, once the order is paid for.
create function public.queue_receipt_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_outbox (user_id, kind, order_id)
  values (new.buyer_id, 'receipt', new.id)
  on conflict on constraint email_outbox_once do nothing;
  return new;
end;
$$;

create trigger orders_queue_receipt after update of status on public.orders
  for each row when (new.status = 'placed' and old.status is distinct from 'placed')
  execute function public.queue_receipt_email();

revoke execute on function public.queue_notification_email, public.queue_receipt_email from public, anon, authenticated;

-- What send-emails needs to write each email.
grant select (id, order_number, buyer_id, seller_id, delivery_speed, delivery_name, delivery_address, delivery_town,
  delivery_postcode, items_pence, postage_pence, fee_pence, total_pence, arrives_on, confirm_by)
  on public.orders to service_role;
grant select (order_id, title, price_pence) on public.order_items to service_role;
grant select (order_id, decision, partial_refund_pence) on public.disputes to service_role;
grant select (order_id, amount_pence, deducted_pence) on public.payouts to service_role;

select cron.schedule(
  'send-emails',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
