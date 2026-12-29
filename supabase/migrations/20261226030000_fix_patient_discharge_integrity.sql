-- Migration: fix_patient_discharge_integrity
-- 1. Crea automáticamente el Episodio #1 al insertar cualquier paciente nuevo (y backfill de huérfanos).
-- 2. Bloquea el alta si el paciente está ocupando una camilla o tiene una cita 'En sala'.
-- 3. Adopta citas y evoluciones con episode_id NULL al cerrar un episodio.
-- 4. Usa la zona horaria local de la clínica (America/Caracas) y compara hora al cancelar citas del mismo día.

-- 1. Trigger AFTER INSERT en public.patients para crear siempre Episodio #1
CREATE OR REPLACE FUNCTION public.create_initial_episode_for_patient()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'America/Caracas')::date;
  v_episode_id uuid;
BEGIN
  IF NEW.care_status <> 'active' OR NEW.active_episode_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.patient_episodes (
    patient_id,
    episode_number,
    reason,
    status,
    opened_at
  )
  VALUES (
    NEW.id,
    1,
    'Tratamiento inicial',
    'active',
    v_today
  )
  ON CONFLICT (patient_id, episode_number) DO UPDATE
    SET updated_at = now()
  RETURNING id INTO v_episode_id;

  UPDATE public.patients
  SET active_episode_id = v_episode_id
  WHERE id = NEW.id
    AND active_episode_id IS NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patients_create_initial_episode ON public.patients;
CREATE TRIGGER trg_patients_create_initial_episode
  AFTER INSERT ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION public.create_initial_episode_for_patient();

REVOKE ALL ON FUNCTION public.create_initial_episode_for_patient() FROM PUBLIC, anon, authenticated;

-- 2. Backfill idempotente para pacientes creados sin episodios después de la migración anterior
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
  CASE WHEN p.care_status = 'discharged' THEN 'discharged' ELSE 'active' END,
  LEAST(
    COALESCE((SELECT MIN(a.appointment_date) FROM public.appointments a WHERE a.patient_id = p.id), (now() AT TIME ZONE 'America/Caracas')::date),
    COALESCE((SELECT MIN(e.evolution_date) FROM public.session_evolutions e WHERE e.patient_id = p.id), (now() AT TIME ZONE 'America/Caracas')::date),
    COALESCE((p.created_at AT TIME ZONE 'America/Caracas')::date, (now() AT TIME ZONE 'America/Caracas')::date)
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

-- 3. Actualizar discharge_patient_atomic:
--    - Bloquea si tiene camilla ocupada o cita 'En sala'
--    - Adopta citas y evoluciones huérfanas (episode_id IS NULL)
--    - Calcula fecha/hora en America/Caracas y solo cancela citas realmente futuras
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
  v_occupied_station_name text;
  v_now timestamptz := now();
  v_local_now timestamp := now() AT TIME ZONE 'America/Caracas';
  v_today date := v_local_now::date;
  v_local_time text := to_char(v_local_now, 'HH24:MI');
  v_clean_reason text := COALESCE(NULLIF(BTRIM(p_discharge_reason), ''), 'Alta terapéutica');
  v_clean_notes text := NULLIF(BTRIM(COALESCE(p_discharge_notes, '')), '');
  v_earliest_open_date date;
  v_cancelled_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  SELECT * INTO v_patient
  FROM public.patients
  WHERE id = p_patient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PATIENT_NOT_FOUND: El paciente no existe.';
  END IF;

  -- Impedir alta si el paciente ocupa una camilla en Estación
  SELECT s.name INTO v_occupied_station_name
  FROM public.stations s
  WHERE s.status = 'Ocupada'
    AND s.patient_id = p_patient_id
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'PATIENT_IN_SESSION: El paciente está siendo atendido en %. Finaliza o devuelve la sesión antes de dar de alta.', v_occupied_station_name;
  END IF;

  -- Impedir alta si el paciente tiene una cita marcada 'En sala'
  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.patient_id = p_patient_id
      AND a.status = 'En sala'
  ) THEN
    RAISE EXCEPTION 'PATIENT_IN_SESSION: El paciente tiene una cita En sala. Finaliza o cambia el estado de la cita antes de dar de alta.';
  END IF;

  -- Buscar episodio activo o crear uno de cierre adoptando la fecha más temprana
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
    SELECT LEAST(
      COALESCE((SELECT MIN(a.appointment_date) FROM public.appointments a WHERE a.patient_id = p_patient_id AND a.episode_id IS NULL), v_today),
      COALESCE((SELECT MIN(e.evolution_date) FROM public.session_evolutions e WHERE e.patient_id = p_patient_id AND e.episode_id IS NULL), v_today),
      COALESCE((v_patient.created_at AT TIME ZONE 'America/Caracas')::date, v_today),
      v_today
    ) INTO v_earliest_open_date;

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
      v_earliest_open_date,
      v_today,
      v_clean_reason,
      v_clean_notes,
      auth.uid()
    )
    RETURNING * INTO v_episode;
  END IF;

  -- Adoptar citas y evoluciones huérfanas (episode_id IS NULL) al episodio cerrado
  UPDATE public.appointments
  SET episode_id = v_episode.id
  WHERE patient_id = p_patient_id
    AND episode_id IS NULL;

  UPDATE public.session_evolutions
  SET episode_id = v_episode.id
  WHERE patient_id = p_patient_id
    AND episode_id IS NULL;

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
        AND status IN ('Pendiente', 'Confirmada')
        AND (
          appointment_date > v_today
          OR (appointment_date = v_today AND appointment_time > v_local_time)
        )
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

-- 4. Actualizar readmit_patient_atomic para usar fecha local America/Caracas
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
  v_today date := (now() AT TIME ZONE 'America/Caracas')::date;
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
      v_today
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
