-- Read-only view for auditing patient session balances directly in PostgreSQL
CREATE OR REPLACE VIEW public.patient_session_balances
WITH (security_invoker = true) AS
SELECT
  p.id AS patient_id,
  p.full_name,
  COALESCE(pay.paid_sessions, 0)::integer AS paid_sessions,
  COALESCE(ev.used_sessions, 0)::integer AS used_sessions,
  (COALESCE(pay.paid_sessions, 0) - COALESCE(ev.used_sessions, 0))::integer AS sessions_balance
FROM public.patients p
LEFT JOIN (
  SELECT patient_id, SUM(sessions_count) AS paid_sessions
  FROM public.payments
  GROUP BY patient_id
) pay ON pay.patient_id = p.id
LEFT JOIN (
  SELECT patient_id, COUNT(*) AS used_sessions
  FROM public.session_evolutions
  GROUP BY patient_id
) ev ON ev.patient_id = p.id;
