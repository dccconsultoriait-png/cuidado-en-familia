-- Llama a la función de avisos cada minuto. No corre en los tests: necesita extensiones de Supabase.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('avisos', '* * * * *', $$
  select net.http_post(url := 'https://redmxiatpnpzmkjuuksh.supabase.co/functions/v1/avisos', body := '{}'::jsonb, timeout_milliseconds := 30000,
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config))) $$);
select cron.schedule('avisos-limpieza', '17 6 * * *', $$
  delete from public.notification_log where tried_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
