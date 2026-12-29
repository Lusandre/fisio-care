-- Migration: patient_discharge_and_episodes
-- Agrega el ciclo de vida de Alta y Reingreso (Episodios de Atención) por paciente,
-- permitiendo diferenciar múltiples ingresos por motivos distintos y llevar control de visitas.

-- 1. Tabla de episodios de atención
CREATE TABLE IF NOT EXISTS public.patient_episodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  episode_number integer NOT NULL CHECK (episode_number >= 1),
  reason text NOT NULL DEFAULT 'Tratamiento inicial',
  medical_history_number text NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'discharged')),
  opened_at date NOT NULL DEFAULT CURRENT_DATE,
  closed_at date NULL,
  discharge_reason text NULL CHECK (
    discharge_reason IS NULL
    OR discharge_reason IN ('Alta terapéutica', 'Alta voluntaria', 'Referido a especialista', 'Otro')
  ),
  discharge_notes text NULL,
  discharged_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_patient_episodes_number
  ON public.patient_episodes (patient_id, episode_number);

CREATE UNIQUE INDEX IF NOT EXISTS uq_patient_episodes_single_active
  ON public.patient_episodes (patient_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_patient_episodes_patient_status
  ON public.patient_episodes (patient_id, status, opened_at DESC);

CREATE OR REPLACE FUNCTION public.set_patient_episodes_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patient_episodes_updated_at ON public.patient_episodes;
CREATE TRIGGER trg_patient_episodes_updated_at
  BEFORE UPDATE ON public.patient_episodes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_patient_episodes_updated_at();

-- 2. Columnas en public.patients
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS care_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS active_episode_id uuid NULL REFERENCES public.patient_episodes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discharged_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS discharge_reason text NULL,
  ADD COLUMN IF NOT EXISTS discharge_notes text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_care_status_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_care_status_check
      CHECK (care_status IN ('active', 'discharged'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_discharge_reason_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_discharge_reason_check
      CHECK (
        discharge_reason IS NULL
        OR discharge_reason IN ('Alta terapéutica', 'Alta voluntaria', 'Referido a especialista', 'Otro')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patients_care_status_name
  ON public.patients (care_status, lower(full_name));

-- 3. Vincular appointments y session_evolutions al episodio
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS episode_id uuid NULL REFERENCES public.patient_episodes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_episode_id
  ON public.appointments (episode_id)
  WHERE episode_id IS NOT NULL;

ALTER TABLE public.session_evolutions
  ADD COLUMN IF NOT EXISTS episode_id uuid NULL REFERENCES public.patient_episodes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_session_evolutions_episode_id
  ON public.session_evolutions (episode_id)
  WHERE episode_id IS NOT NULL;

-- 4. Backfill idempotente para pacientes existentes sin episodios
INSERT INTO public.patient_episodes (
  patient_id,
  episode_number,
  reason,
  status,
  opened_at
)
SELECT
  p.id,
  1,
  COALESCE(
    NULLIF(BTRIM(ca.medical_diagnosis), ''),
    'Tratamiento inicial'
  ),
  'active',
  LEAST(
    COALESCE((SELECT MIN(a.appointment_date) FROM public.appointments a WHERE a.patient_id = p.id), CURRENT_DATE),
    COALESCE((SELECT MIN(e.evolution_date) FROM public.session_evolutions e WHERE e.patient_id = p.id), CURRENT_DATE),
    COALESCE(p.created_at::date, CURRENT_DATE)
  )
FROM public.patients p
LEFT JOIN public.clinical_assessments ca ON ca.patient_id = p.id
WHERE NOT EXISTS (
  SELECT 1 FROM public.patient_episodes pe WHERE pe.patient_id = p.id
);

UPDATE public.patients p
SET active_episode_id = pe.id
FROM public.patient_episodes pe
WHERE pe.patient_id = p.id
  AND pe.status = 'active'
  AND p.active_episode_id IS NULL
  AND p.care_status = 'active';

UPDATE public.appointments a
SET episode_id = pe.id
FROM public.patient_episodes pe
WHERE pe.patient_id = a.patient_id
  AND pe.episode_number = 1
  AND a.episode_id IS NULL;

UPDATE public.session_evolutions se
SET episode_id = COALESCE(
  (SELECT a.episode_id FROM public.appointments a WHERE a.id = se.appointment_id),
  (SELECT pe.id FROM public.patient_episodes pe WHERE pe.patient_id = se.patient_id AND pe.episode_number = 1 LIMIT 1)
)
WHERE se.episode_id IS NULL;

-- 5. Permisos y RLS en public.patient_episodes
GRANT SELECT, INSERT, UPDATE ON public.patient_episodes TO authenticated;

ALTER TABLE public.patient_episodes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated staff can read patient episodes" ON public.patient_episodes;
CREATE POLICY "Authenticated staff can read patient episodes"
  ON public.patient_episodes
  FOR SELECT
  TO authenticated
  USING (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text, 'pasante'::text])
  );

DROP POLICY IF EXISTS "Clinical and reception staff can insert patient episodes" ON public.patient_episodes;
CREATE POLICY "Clinical and reception staff can insert patient episodes"
  ON public.patient_episodes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text])
  );

DROP POLICY IF EXISTS "Clinical and reception staff can update patient episodes" ON public.patient_episodes;
CREATE POLICY "Clinical and reception staff can update patient episodes"
  ON public.patient_episodes
  FOR UPDATE
  TO authenticated
  USING (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text])
  )
  WITH CHECK (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text])
  );

-- 6. RPC atómica: dar de alta a un paciente
CREATE OR REPLACE FUNCTION public.discharge_patient_atomic(
  p_patient_id uuid,
  p_discharge_reason text,
  p_discharge_notes text DEFAULT NULL,
  p_cancel_future_appointments boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patients%rowtype;
  v_episode public.patient_episodes%rowtype;
  v_now timestamptz := now();
  v_today date := CURRENT_DATE;
  v_clean_reason text := COALESCE(NULLIF(BTRIM(p_discharge_reason), ''), 'Alta terapéutica');
  v_clean_notes text := NULLIF(BTRIM(COALESCE(p_discharge_notes, '')), '');
  v_cancelled_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  SELECT * INTO v_patient
  FROM public.patients
  WHERE id = p_patient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PATIENT_NOT_FOUND: El paciente no existe.';
  END IF;

  -- Buscar episodio activo o crear uno de cierre si no existía
  SELECT * INTO v_episode
  FROM public.patient_episodes
  WHERE patient_id = p_patient_id
    AND status = 'active'
  ORDER BY episode_number DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.patient_episodes
    SET status = 'discharged',
        closed_at = v_today,
        discharge_reason = v_clean_reason,
        discharge_notes = v_clean_notes,
        discharged_by = auth.uid()
    WHERE id = v_episode.id
    RETURNING * INTO v_episode;
  ELSE
    INSERT INTO public.patient_episodes (
      patient_id,
      episode_number,
      reason,
      status,
      opened_at,
      closed_at,
      discharge_reason,
      discharge_notes,
      discharged_by
    )
    VALUES (
      p_patient_id,
      COALESCE((SELECT MAX(episode_number) FROM public.patient_episodes WHERE patient_id = p_patient_id), 0) + 1,
      'Tratamiento inicial',
      'discharged',
      v_today,
      v_today,
      v_clean_reason,
      v_clean_notes,
      auth.uid()
    )
    RETURNING * INTO v_episode;
  END IF;

  UPDATE public.patients
  SET care_status = 'discharged',
      active_episode_id = NULL,
      discharged_at = v_now,
      discharge_reason = v_clean_reason,
      discharge_notes = v_clean_notes
  WHERE id = p_patient_id;

  IF p_cancel_future_appointments THEN
    WITH cancelled AS (
      UPDATE public.appointments
      SET status = 'Cancelada'
      WHERE patient_id = p_patient_id
        AND appointment_date >= v_today
        AND status IN ('Pendiente', 'Confirmada')
      RETURNING id
    )
    SELECT COALESCE(array_agg(id), ARRAY[]::uuid[])
    INTO v_cancelled_ids
    FROM cancelled;
  END IF;

  RETURN jsonb_build_object(
    'episode', to_jsonb(v_episode),
    'discharged_at', v_now,
    'cancelled_appointment_ids', to_jsonb(v_cancelled_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.discharge_patient_atomic(uuid, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.discharge_patient_atomic(uuid, text, text, boolean) TO authenticated;

-- 7. RPC atómica: reactivar / nuevo ingreso de paciente
CREATE OR REPLACE FUNCTION public.readmit_patient_atomic(
  p_patient_id uuid,
  p_reason text,
  p_medical_history_number text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patients%rowtype;
  v_existing_active public.patient_episodes%rowtype;
  v_episode public.patient_episodes%rowtype;
  v_next_num integer;
  v_clean_reason text := COALESCE(NULLIF(BTRIM(p_reason), ''), 'Nuevo ingreso');
  v_clean_hist text := NULLIF(BTRIM(COALESCE(p_medical_history_number, '')), '');
BEGIN
  SELECT * INTO v_patient
  FROM public.patients
  WHERE id = p_patient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PATIENT_NOT_FOUND: El paciente no existe.';
  END IF;

  -- Si ya tiene un episodio activo, lo reutiliza y actualiza su motivo si aplica
  SELECT * INTO v_existing_active
  FROM public.patient_episodes
  WHERE patient_id = p_patient_id
    AND status = 'active'
  ORDER BY episode_number DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.patient_episodes
    SET reason = v_clean_reason,
        medical_history_number = COALESCE(v_clean_hist, medical_history_number)
    WHERE id = v_existing_active.id
    RETURNING * INTO v_episode;
  ELSE
    SELECT COALESCE(MAX(episode_number), 0) + 1
    INTO v_next_num
    FROM public.patient_episodes
    WHERE patient_id = p_patient_id;

    INSERT INTO public.patient_episodes (
      patient_id,
      episode_number,
      reason,
      medical_history_number,
      status,
      opened_at
    )
    VALUES (
      p_patient_id,
      v_next_num,
      v_clean_reason,
      v_clean_hist,
      'active',
      CURRENT_DATE
    )
    RETURNING * INTO v_episode;
  END IF;

  UPDATE public.patients
  SET care_status = 'active',
      active_episode_id = v_episode.id,
      discharged_at = NULL,
      discharge_reason = NULL,
      discharge_notes = NULL
  WHERE id = p_patient_id;

  RETURN to_jsonb(v_episode);
END;
$$;

REVOKE ALL ON FUNCTION public.readmit_patient_atomic(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.readmit_patient_atomic(uuid, text, text) TO authenticated;

-- 8. Actualizar finalize_station_session_atomic para vincular episode_id automáticamente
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
  v_episode_id uuid;
BEGIN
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

  -- Resolver el episodio activo del paciente o el de la cita
  SELECT COALESCE(v_apt.episode_id, p.active_episode_id)
  INTO v_episode_id
  FROM public.patients p
  WHERE p.id = p_patient_id;

  INSERT INTO public.session_evolutions (
    appointment_id,
    patient_id,
    therapist_id,
    episode_id,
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
    v_episode_id,
    p_pain_scale,
    p_mobility_level,
    '',
    COALESCE(NULLIF(BTRIM(p_clinical_notes), ''), 'Sesión completada en sala.'),
    COALESCE(p_applied_therapies, '[]'::jsonb),
    '[]'::jsonb
  )
  RETURNING id INTO v_evolution_id;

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
    'package_deducted', v_deducted,
    'episode_id', v_episode_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_station_session_atomic(text, uuid, uuid, uuid, integer, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_station_session_atomic(text, uuid, uuid, uuid, integer, text, text, jsonb) TO authenticated;
