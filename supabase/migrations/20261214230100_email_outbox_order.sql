-- send-emails sends the oldest emails first, so it needs to read when each was queued.
grant select (created_at) on public.email_outbox to service_role;
