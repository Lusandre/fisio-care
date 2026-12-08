-- Migration: enhance_appointments_duration
-- Agrega soporte de duración variable (duration_minutes), auditoría (updated_at, created_by)
-- e índice compuesto por rango de fechas para la Agenda Clínica.
-- Nota: Se conserva idx_appointments_no_conflict (choque exacto de hora de inicio)
-- permitiendo solapamientos parciales en sala cuando un fisioterapeuta atiende camillas en paralelo.

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_by uuid NULL DEFAULT auth.uid();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'appointments_duration_minutes_check'
      AND conrelid = 'public.appointments'::regclass
  ) THEN
    ALTER TABLE public.appointments
      ADD CONSTRAINT appointments_duration_minutes_check
      CHECK (duration_minutes BETWEEN 30 AND 240);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_appointments_date_therapist
  ON public.appointments (appointment_date, therapist_id);

CREATE OR REPLACE FUNCTION public.set_appointments_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_appointments_updated_at();
