-- Script de programación del Cron Job diario para sincronizar la tasa oficial BCV.
-- Ejecutar una sola vez en el SQL Editor de Supabase después de desplegar la Edge Function `sync-dollar-rate`.
--
-- Horario: '5 13,17 * * 1-5' (UTC)
--   -> Lunes a viernes a las 09:05 AM y 01:05 PM hora de Venezuela (UTC-4).
--
-- REEMPLAZA antes de ejecutar:
--   <PROJECT_REF>       -> Ref de tu proyecto Supabase (ej. zdpkqadcvidebpkheduk)
--   <SERVICE_ROLE_KEY>  -> Tu SUPABASE_SERVICE_ROLE_KEY (o un secret de Vault)

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Elimina el job previo si existe para permitir re-ejecución idempotente
SELECT cron.unschedule('sync-bcv-rate-daily')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'sync-bcv-rate-daily'
);

SELECT cron.schedule(
  'sync-bcv-rate-daily',
  '5 13,17 * * 1-5',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/sync-dollar-rate',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY>'
    ),
    body := jsonb_build_object('trigger', 'pg_cron')
  ) AS request_id;
  $$
);

-- Verificar que el job quedó programado:
-- SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'sync-bcv-rate-daily';
