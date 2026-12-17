-- Allow multiple active appointments for the same therapist at the same date and start time
-- (parallel beds / concurrent sessions), and set default duration_minutes to 120.

DROP INDEX IF EXISTS public.idx_appointments_no_conflict;

ALTER TABLE public.appointments
  ALTER COLUMN duration_minutes SET DEFAULT 120;
