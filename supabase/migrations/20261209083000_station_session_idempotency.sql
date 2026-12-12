-- Idempotent migration: prevent duplicate session_evolutions per appointment
-- and encapsulate station session finalization in an atomic RPC with row locking.

-- 1. Deduplicate any existing session_evolutions sharing the same appointment_id
--    (keeps the earliest recorded row).
DELETE FROM public.session_evolutions se
USING (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY appointment_id
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM public.session_evolutions
  WHERE appointment_id IS NOT NULL
) dup
WHERE se.id = dup.id
  AND dup.rn > 1;

-- 2. Enforce uniqueness at the database engine level (allows multiple NULLs).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.session_evolutions'::regclass
      AND conname = 'uq_session_evolutions_appointment_id'
  ) THEN
    ALTER TABLE public.session_evolutions
      ADD CONSTRAINT uq_session_evolutions_appointment_id UNIQUE (appointment_id);
  END IF;
END
$$;

-- 3. Atomic RPC to finalize a station session safely under concurrency.
CREATE OR REPLACE FUNCTION public.finalize_station_session_atomic(
  p_station_id text,
  p_appointment_id uuid,
  p_patient_id uuid,
  p_therapist_id uuid,
  p_pain_scale integer,
  p_mobility_level text,
  p_clinical_notes text,
  p_applied_therapies jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_station public.stations%rowtype;
  v_apt public.appointments%rowtype;
  v_pkg public.patient_packages%rowtype;
  v_deducted boolean := false;
  v_evolution_id uuid;
BEGIN
  -- Lock the bed/station row first
  SELECT * INTO v_station
  FROM public.stations
  WHERE id = p_station_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STATION_NOT_FOUND: La camilla % no existe.', p_station_id;
  END IF;

  IF v_station.status <> 'Ocupada' OR v_station.patient_id IS DISTINCT FROM p_patient_id THEN
    RAISE EXCEPTION 'SESSION_ALREADY_FINALIZED: La sesión en % ya fue finalizada o la camilla fue liberada.', v_station.name;
  END IF;

  -- Lock the appointment row if present and ensure it is not already completed
  IF p_appointment_id IS NOT NULL THEN
    SELECT * INTO v_apt
    FROM public.appointments
    WHERE id = p_appointment_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'APPOINTMENT_NOT_FOUND: La cita asociada no existe.';
    END IF;

    IF v_apt.status = 'Completada' THEN
      RAISE EXCEPTION 'SESSION_ALREADY_FINALIZED: Esta cita ya fue completada previamente.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.session_evolutions
      WHERE appointment_id = p_appointment_id
    ) THEN
      RAISE EXCEPTION 'SESSION_ALREADY_FINALIZED: Ya existe una evolución registrada para esta cita.';
    END IF;

    v_deducted := v_apt.package_deducted;

    IF NOT v_apt.package_deducted THEN
      SELECT * INTO v_pkg
      FROM public.patient_packages
      WHERE patient_id = v_apt.patient_id
        AND is_active = true
        AND remaining_sessions > 0
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.patient_packages
        SET remaining_sessions = remaining_sessions - 1,
            is_active = (remaining_sessions - 1) > 0
        WHERE id = v_pkg.id;
        v_deducted := true;
      END IF;
    END IF;
  END IF;

  -- Insert evolution record (also guarded by uq_session_evolutions_appointment_id)
  INSERT INTO public.session_evolutions (
    appointment_id,
    patient_id,
    therapist_id,
    pain_scale,
    mobility_level,
    mobility_notes,
    clinical_notes,
    applied_therapies,
    home_routine
  ) VALUES (
    p_appointment_id,
    p_patient_id,
    p_therapist_id,
    p_pain_scale,
    p_mobility_level,
    '',
    COALESCE(NULLIF(BTRIM(p_clinical_notes), ''), 'Sesión completada en sala.'),
    COALESCE(p_applied_therapies, '[]'::jsonb),
    '[]'::jsonb
  )
  RETURNING id INTO v_evolution_id;

  -- Conditionally update appointment status
  IF p_appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET status = 'Completada',
        package_deducted = v_deducted
    WHERE id = p_appointment_id
      AND status <> 'Completada';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'SESSION_ALREADY_FINALIZED: La cita ya fue completada por otra petición.';
    END IF;
  END IF;

  -- Release station
  UPDATE public.stations
  SET status = 'Libre',
      patient_id = NULL,
      appointment_id = NULL,
      therapist_id = NULL,
      started_at = NULL
  WHERE id = p_station_id;

  RETURN jsonb_build_object(
    'evolution_id', v_evolution_id,
    'appointment_id', p_appointment_id,
    'station_id', p_station_id,
    'package_deducted', v_deducted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_station_session_atomic(text, uuid, uuid, uuid, integer, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_station_session_atomic(text, uuid, uuid, uuid, integer, text, text, jsonb) TO authenticated;
