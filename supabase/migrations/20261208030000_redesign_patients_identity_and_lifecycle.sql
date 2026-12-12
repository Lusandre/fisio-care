-- Migration: redesign_patients_identity_and_lifecycle
-- Rediseña public.patients con ciclo de vida ('quick' | 'complete'),
-- documento separado (V/E + dígitos), soporte para niños sin cédula con representante legal,
-- eliminación de contacto de emergencia y validación condicional en PostgreSQL.

ALTER TABLE public.patients
  DROP COLUMN IF EXISTS cedula,
  DROP COLUMN IF EXISTS emergency_contact_name,
  DROP COLUMN IF EXISTS emergency_contact_phone;

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS profile_status text NOT NULL DEFAULT 'quick',
  ADD COLUMN IF NOT EXISTS is_minor_without_id boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS document_type text NULL,
  ADD COLUMN IF NOT EXISTS document_number text NULL,
  ADD COLUMN IF NOT EXISTS representative_name text NULL,
  ADD COLUMN IF NOT EXISTS representative_document_type text NULL,
  ADD COLUMN IF NOT EXISTS representative_document_number text NULL,
  ADD COLUMN IF NOT EXISTS home_phone text NULL,
  ADD COLUMN IF NOT EXISTS birth_date date NULL,
  ADD COLUMN IF NOT EXISTS dominant_hand text NULL,
  ADD COLUMN IF NOT EXISTS occupation text NULL,
  ADD COLUMN IF NOT EXISTS address text NULL,
  ADD COLUMN IF NOT EXISTS referred_by text NULL,
  ADD COLUMN IF NOT EXISTS created_by uuid NULL DEFAULT auth.uid();

ALTER TABLE public.patients
  ALTER COLUMN email DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_profile_status_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_profile_status_check
      CHECK (profile_status IN ('quick', 'complete'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_full_name_length_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_full_name_length_check
      CHECK (char_length(btrim(full_name)) >= 3);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_phone_length_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_phone_length_check
      CHECK (char_length(btrim(phone)) >= 7);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_document_type_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_document_type_check
      CHECK (document_type IS NULL OR document_type IN ('V', 'E'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_document_number_digits_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_document_number_digits_check
      CHECK (document_number IS NULL OR document_number ~ '^\d{6,9}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_rep_document_type_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_rep_document_type_check
      CHECK (representative_document_type IS NULL OR representative_document_type IN ('V', 'E'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_rep_document_number_digits_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_rep_document_number_digits_check
      CHECK (representative_document_number IS NULL OR representative_document_number ~ '^\d{6,9}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_birth_date_range_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_birth_date_range_check
      CHECK (
        birth_date IS NULL
        OR (birth_date <= CURRENT_DATE AND birth_date >= CURRENT_DATE - INTERVAL '110 years')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_dominant_hand_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_dominant_hand_check
      CHECK (dominant_hand IS NULL OR dominant_hand IN ('Diestro', 'Zurdo', 'Ambidiestro'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_identity_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_identity_check CHECK (
        (
          is_minor_without_id = false
          AND document_type IS NOT NULL
          AND document_number IS NOT NULL
        )
        OR
        (
          is_minor_without_id = true
          AND document_type IS NULL
          AND document_number IS NULL
          AND nullif(btrim(representative_name), '') IS NOT NULL
          AND representative_document_type IS NOT NULL
          AND representative_document_number IS NOT NULL
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'patients_complete_profile_required_check' AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_complete_profile_required_check CHECK (
        profile_status <> 'complete' OR (
          birth_date IS NOT NULL
          AND dominant_hand IS NOT NULL
          AND nullif(btrim(occupation), '') IS NOT NULL
          AND nullif(btrim(address), '') IS NOT NULL
        )
      );
  END IF;
END $$;

-- Índice único parcial para cédulas propias (permite múltiples menores bajo el mismo representante)
CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_unique_document
  ON public.patients (document_type, document_number)
  WHERE is_minor_without_id = false AND document_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_patients_representative_doc
  ON public.patients (representative_document_type, representative_document_number)
  WHERE is_minor_without_id = true;

CREATE INDEX IF NOT EXISTS idx_patients_full_name_lower
  ON public.patients (lower(full_name));

CREATE OR REPLACE FUNCTION public.set_patients_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patients_updated_at ON public.patients;
CREATE TRIGGER trg_patients_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION public.set_patients_updated_at();

-- RLS: permitir también a fisioterapeutas completar la ficha del paciente en Evaluación Inicial
DROP POLICY IF EXISTS "Reception and admin can update patients" ON public.patients;
CREATE POLICY "Clinical staff can update patients"
  ON public.patients
  FOR UPDATE
  TO authenticated
  USING (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text])
  )
  WITH CHECK (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text, 'fisioterapeuta'::text])
  );
