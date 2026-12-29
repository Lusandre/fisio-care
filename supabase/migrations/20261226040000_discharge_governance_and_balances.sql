-- Migration: discharge_governance_and_balances
-- 1. Agrega forfeited_sessions en patient_episodes para liquidar/expirar sesiones a favor al dar de alta.
-- 2. Actualiza la vista patient_session_balances para descontar forfeited_sessions.
-- 3. Refuerza permisos por rol en discharge_patient_atomic (recepcion solo puede registrar Alta voluntaria / Otro).
-- 4. Agrega RPCs atómicas: revert_patient_discharge_atomic y update_episode_discharge_info.
-- 5. Agrega plantilla del sistema 'patient_discharge' en message_templates.

-- 1. Columna forfeited_sessions en patient_episodes
ALTER TABLE public.patient_episodes
  ADD COLUMN IF NOT EXISTS forfeited_sessions integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patient_episodes_forfeited_sessions_check'
      AND conrelid = 'public.patient_episodes'::regclass
  ) THEN
    ALTER TABLE public.patient_episodes
      ADD CONSTRAINT patient_episodes_forfeited_sessions_check
      CHECK (forfeited_sessions >= 0);
  END IF;
END $$;

-- 2. Actualizar vista de auditoría de saldos de sesiones
CREATE OR REPLACE VIEW public.patient_session_balances
WITH (security_invoker = true) AS
SELECT
  p.id AS patient_id,
  p.full_name,
  COALESCE(pay.paid_sessions, 0)::integer AS paid_sessions,
  COALESCE(ev.used_sessions, 0)::integer AS used_sessions,
  (
    COALESCE(pay.paid_sessions, 0)
    - COALESCE(ev.used_sessions, 0)
    - COALESCE(ep.forfeited_sessions, 0)
  )::integer AS sessions_balance
FROM public.patients p
LEFT JOIN (
  SELECT patient_id, SUM(sessions_count) AS paid_sessions
  FROM public.payments
  WHERE status IS DISTINCT FROM 'voided'
  GROUP BY patient_id
) pay ON pay.patient_id = p.id
LEFT JOIN (
  SELECT patient_id, COUNT(*) AS used_sessions
  FROM public.session_evolutions
  GROUP BY patient_id
) ev ON ev.patient_id = p.id
LEFT JOIN (
  SELECT patient_id, SUM(forfeited_sessions) AS forfeited_sessions
  FROM public.patient_episodes
  GROUP BY patient_id
) ep ON ep.patient_id = p.id;

-- 3. Actualizar discharge_patient_atomic con control de rol y liquidación opcional de sesiones a favor
DROP FUNCTION IF EXISTS public.discharge_patient_atomic(uuid, text, text, boolean);

CREATE OR REPLACE FUNCTION public.discharge_patient_atomic(
  p_patient_id uuid,
  p_discharge_reason text,
  p_discharge_notes text DEFAULT NULL,
  p_cancel_future_appointments boolean DEFAULT true,
  p_forfeit_remaining_sessions boolean DEFAULT false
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
  v_user_role text := private.current_user_role();
  v_clean_reason text := COALESCE(NULLIF(BTRIM(p_discharge_reason), ''), 'Alta terapéutica');
  v_clean_notes text := NULLIF(BTRIM(COALESCE(p_discharge_notes, '')), '');
  v_earliest_open_date date;
  v_cancelled_ids uuid[] := ARRAY[]::uuid[];
  v_forfeited integer := 0;
  v_paid_sessions integer := 0;
  v_used_sessions integer := 0;
  v_prev_forfeited integer := 0;
BEGIN
  IF v_user_role NOT IN ('admin', 'fisioterapeuta', 'recepcion') THEN
    RAISE EXCEPTION 'FORBIDDEN: No tienes permisos para dar de alta pacientes.';
  END IF;

  IF v_user_role = 'recepcion' AND v_clean_reason IN ('Alta terapéutica', 'Referido a especialista') THEN
    RAISE EXCEPTION 'CLINICAL_DISCHARGE_FORBIDDEN: Solo fisioterapeutas o administración pueden emitir un alta terapéutica o referencia a especialista.';
  END IF;

  SELECT * INTO v_patient
  FROM public.patients
  WHERE id = p_patient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PATIENT_NOT_FOUND: El paciente no existe.';
  END IF;

  SELECT s.name INTO v_occupied_station_name
  FROM public.stations s
  WHERE s.status = 'Ocupada'
    AND s.patient_id = p_patient_id
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'PATIENT_IN_SESSION: El paciente está siendo atendido en %. Finaliza o devuelve la sesión antes de dar de alta.', v_occupied_station_name;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.patient_id = p_patient_id
      AND a.status = 'En sala'
  ) THEN
    RAISE EXCEPTION 'PATIENT_IN_SESSION: El paciente tiene una cita En sala. Finaliza o cambia el estado de la cita antes de dar de alta.';
  END IF;

  IF p_forfeit_remaining_sessions THEN
    SELECT COALESCE(SUM(
      CASE
        WHEN COALESCE(sessions_count, 0) > 0 THEN sessions_count
        WHEN concept_type = 'Cita individual' THEN 1
        ELSE 0
      END
    ), 0)::integer
    INTO v_paid_sessions
    FROM public.payments
    WHERE patient_id = p_patient_id
      AND status IS DISTINCT FROM 'voided';

    SELECT COUNT(*)::integer
    INTO v_used_sessions
    FROM public.session_evolutions
    WHERE patient_id = p_patient_id;

    SELECT COALESCE(SUM(forfeited_sessions), 0)::integer
    INTO v_prev_forfeited
    FROM public.patient_episodes
    WHERE patient_id = p_patient_id;

    v_forfeited := GREATEST(0, v_paid_sessions - v_used_sessions - v_prev_forfeited);

    UPDATE public.patient_packages
    SET is_active = false,
        remaining_sessions = 0
    WHERE patient_id = p_patient_id
      AND is_active = true;
  END IF;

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
        discharged_by = auth.uid(),
        forfeited_sessions = v_forfeited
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
      discharged_by,
      forfeited_sessions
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
      auth.uid(),
      v_forfeited
    )
    RETURNING * INTO v_episode;
  END IF;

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
    'cancelled_appointment_ids', to_jsonb(v_cancelled_ids),
    'forfeited_sessions', v_forfeited
  );
END;
$$;

REVOKE ALL ON FUNCTION public.discharge_patient_atomic(uuid, text, text, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.discharge_patient_atomic(uuid, text, text, boolean, boolean) TO authenticated;

-- 4. RPC atómica: revertir alta por error (reabre el mismo episodio sin crear Episodio #N+1)
CREATE OR REPLACE FUNCTION public.revert_patient_discharge_atomic(
  p_patient_id uuid,
  p_episode_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patients%rowtype;
  v_episode public.patient_episodes%rowtype;
  v_user_role text := private.current_user_role();
BEGIN
  IF v_user_role NOT IN ('admin', 'fisioterapeuta', 'recepcion') THEN
    RAISE EXCEPTION 'FORBIDDEN: No tienes permisos para revertir un alta.';
  END IF;

  SELECT * INTO v_patient
  FROM public.patients
  WHERE id = p_patient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PATIENT_NOT_FOUND: El paciente no existe.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.patient_episodes
    WHERE patient_id = p_patient_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'EPISODE_ALREADY_ACTIVE: El paciente ya tiene un episodio activo.';
  END IF;

  IF p_episode_id IS NOT NULL THEN
    SELECT * INTO v_episode
    FROM public.patient_episodes
    WHERE id = p_episode_id
      AND patient_id = p_patient_id
      AND status = 'discharged'
    FOR UPDATE;
  ELSE
    SELECT * INTO v_episode
    FROM public.patient_episodes
    WHERE patient_id = p_patient_id
      AND status = 'discharged'
    ORDER BY episode_number DESC
    LIMIT 1
    FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DISCHARGED_EPISODE_NOT_FOUND: No hay un episodio dado de alta para revertir.';
  END IF;

  IF v_user_role = 'recepcion' AND v_episode.discharge_reason IN ('Alta terapéutica', 'Referido a especialista') THEN
    RAISE EXCEPTION 'CLINICAL_DISCHARGE_FORBIDDEN: Solo fisioterapeutas o administración pueden revertir un alta terapéutica o referencia a especialista.';
  END IF;

  UPDATE public.patient_episodes
  SET status = 'active',
      closed_at = NULL,
      discharge_reason = NULL,
      discharge_notes = NULL,
      discharged_by = NULL,
      forfeited_sessions = 0
  WHERE id = v_episode.id
  RETURNING * INTO v_episode;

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

REVOKE ALL ON FUNCTION public.revert_patient_discharge_atomic(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revert_patient_discharge_atomic(uuid, uuid) TO authenticated;

-- 5. RPC atómica: editar motivo y nota de cierre de un episodio ya cerrado
CREATE OR REPLACE FUNCTION public.update_episode_discharge_info(
  p_episode_id uuid,
  p_discharge_reason text,
  p_discharge_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_episode public.patient_episodes%rowtype;
  v_user_role text := private.current_user_role();
  v_clean_reason text := COALESCE(NULLIF(BTRIM(p_discharge_reason), ''), 'Alta terapéutica');
  v_clean_notes text := NULLIF(BTRIM(COALESCE(p_discharge_notes, '')), '');
  v_latest_episode_id uuid;
BEGIN
  IF v_user_role NOT IN ('admin', 'fisioterapeuta', 'recepcion') THEN
    RAISE EXCEPTION 'FORBIDDEN: No tienes permisos para editar el cierre del episodio.';
  END IF;

  IF v_user_role = 'recepcion' AND v_clean_reason IN ('Alta terapéutica', 'Referido a especialista') THEN
    RAISE EXCEPTION 'CLINICAL_DISCHARGE_FORBIDDEN: Solo fisioterapeutas o administración pueden asignar ese motivo clínico de alta.';
  END IF;

  SELECT * INTO v_episode
  FROM public.patient_episodes
  WHERE id = p_episode_id
    AND status = 'discharged'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EPISODE_NOT_FOUND: El episodio cerrado no existe.';
  END IF;

  UPDATE public.patient_episodes
  SET discharge_reason = v_clean_reason,
      discharge_notes = v_clean_notes
  WHERE id = v_episode.id
  RETURNING * INTO v_episode;

  SELECT id INTO v_latest_episode_id
  FROM public.patient_episodes
  WHERE patient_id = v_episode.patient_id
  ORDER BY episode_number DESC
  LIMIT 1;

  IF v_latest_episode_id = v_episode.id THEN
    UPDATE public.patients
    SET discharge_reason = v_clean_reason,
        discharge_notes = v_clean_notes
    WHERE id = v_episode.patient_id
      AND care_status = 'discharged';
  END IF;

  RETURN to_jsonb(v_episode);
END;
$$;

REVOKE ALL ON FUNCTION public.update_episode_discharge_info(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_episode_discharge_info(uuid, text, text) TO authenticated;

-- 6. Plantilla del sistema para mensaje de alta por WhatsApp
INSERT INTO public.message_templates (
  template_key,
  name,
  category,
  description,
  body,
  is_system,
  is_active,
  sort_order
)
VALUES (
  'patient_discharge',
  'Alta y recomendaciones',
  'whatsapp',
  'Mensaje de cierre de tratamiento y seguimiento tras el alta del paciente.',
  'Hola {{paciente}}, desde {{clinica}} nos alegra haberte acompañado en tu recuperación. Te confirmamos tu alta con fecha {{fecha}}. Recuerda continuar con tus ejercicios en casa y escribirnos si necesitas una revisión en el futuro. ¡Mucho éxito!',
  true,
  true,
  5
)
ON CONFLICT (template_key) DO NOTHING;
