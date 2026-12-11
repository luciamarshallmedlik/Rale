-- O3: run process-deadlines every 5 minutes. The project address and cron secret live in Supabase Vault
-- (project_url, cron_secret), set by hand, so no secret is in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'process-deadlines',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/process-deadlines',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
