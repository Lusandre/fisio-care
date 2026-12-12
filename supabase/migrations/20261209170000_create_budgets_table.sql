-- Create public.budgets table linked to patients and initial evaluation history_number

CREATE TABLE IF NOT EXISTS public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_code text NOT NULL DEFAULT ('PRES-' || upper(substr(gen_random_uuid()::text, 1, 6))),
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  history_number text,
  city text NOT NULL DEFAULT 'PUERTO LA CRUZ',
  issued_date date NOT NULL DEFAULT CURRENT_DATE,
  patient_name text NOT NULL,
  patient_document text NOT NULL DEFAULT '',
  patient_gender text NOT NULL DEFAULT 'masculino' CHECK (patient_gender IN ('masculino', 'femenino')),
  patient_age integer NOT NULL DEFAULT 0 CHECK (patient_age >= 0),
  medical_diagnosis text NOT NULL DEFAULT '',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_usd numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_usd >= 0),
  validity_days integer NOT NULL DEFAULT 5 CHECK (validity_days > 0),
  payment_beneficiary text NOT NULL DEFAULT 'Yudleydis León V- 17.406.808, Cuenta corriente 0134-0062-81-0621047660 BANESCO, fisioterapiaceltaleon@gmail.com.',
  zelle_email text NOT NULL DEFAULT 'Fisioterapiaceltaleon@gmail.com',
  extra_note text NOT NULL DEFAULT 'NOTA: LAS ONDAS DE CHOQUE Y LA RADIOFRECUENCIA SELECTIVA ES UN MONTO APARTE DE LA TERAPIA CONVENCIONAL.',
  therapist_name text NOT NULL DEFAULT 'Lcda. Ft. Yudleydis León',
  therapist_title text NOT NULL DEFAULT 'FISIOTERAPEUTA',
  therapist_credentials text NOT NULL DEFAULT 'MPPS: 2446 EVCF: 2661',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budgets_issued_date_desc
  ON public.budgets (issued_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_budgets_patient_id
  ON public.budgets (patient_id)
  WHERE patient_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_budgets_history_number
  ON public.budgets (history_number)
  WHERE history_number IS NOT NULL;

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'budgets' AND policyname = 'Authenticated staff can view budgets'
  ) THEN
    CREATE POLICY "Authenticated staff can view budgets"
      ON public.budgets
      FOR SELECT
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta', 'pasante']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'budgets' AND policyname = 'Staff can insert budgets'
  ) THEN
    CREATE POLICY "Staff can insert budgets"
      ON public.budgets
      FOR INSERT
      TO authenticated
      WITH CHECK (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'budgets' AND policyname = 'Admin can delete budgets'
  ) THEN
    CREATE POLICY "Admin can delete budgets"
      ON public.budgets
      FOR DELETE
      TO authenticated
      USING (private.current_user_role() = 'admin');
  END IF;
END
$$;
