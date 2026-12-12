-- Upgrade public.payments for real Cashier:
-- - Flexible sessions/advances, extra treatments, partial/full budget payments
-- - Mixed (split) payments across USD and Bs methods
-- - Therapist attribution (therapist_id) and budget linkage (budget_id)

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS therapist_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sessions_count integer NOT NULL DEFAULT 0 CHECK (sessions_count >= 0),
  ADD COLUMN IF NOT EXISTS line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_splits jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_concept_type_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_concept_type_check
  CHECK (
    concept_type = ANY (
      ARRAY[
        'Cita individual'::text,
        'Paquete 10 sesiones'::text,
        'Sesión / Adelanto'::text,
        'Tratamiento adicional'::text,
        'Sesiones + Adicionales'::text,
        'Abono a presupuesto'::text,
        'Presupuesto completo'::text
      ]
    )
  );

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_currency_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_currency_check
  CHECK (currency = ANY (ARRAY['USD'::text, 'Bs'::text, 'Mixto'::text]));

CREATE INDEX IF NOT EXISTS idx_payments_date_created_desc
  ON public.payments (payment_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_therapist_id
  ON public.payments (therapist_id)
  WHERE therapist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_budget_id
  ON public.payments (budget_id)
  WHERE budget_id IS NOT NULL;

-- Atomic RPC to record single or mixed payments with frozen USD/Bs totals and exchange rate.
CREATE OR REPLACE FUNCTION public.record_payment_atomic(
  p_patient_id uuid,
  p_therapist_id uuid,
  p_budget_id uuid,
  p_appointment_id uuid,
  p_concept text,
  p_concept_type text,
  p_sessions_count integer,
  p_line_items jsonb,
  p_payment_splits jsonb,
  p_method_name text,
  p_currency text,
  p_amount_usd numeric,
  p_amount_bs numeric,
  p_exchange_rate numeric,
  p_reference text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_payment_id uuid;
  v_time_str text;
BEGIN
  IF p_amount_usd IS NULL OR p_amount_usd <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT_USD: El monto en USD debe ser mayor a cero.';
  END IF;

  IF p_exchange_rate IS NULL OR p_exchange_rate <= 0 THEN
    RAISE EXCEPTION 'INVALID_EXCHANGE_RATE: La tasa BCV debe ser mayor a cero.';
  END IF;

  IF p_amount_bs IS NULL OR p_amount_bs <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT_BS: El monto en Bs debe ser mayor a cero.';
  END IF;

  v_time_str := to_char(now() AT TIME ZONE 'America/Caracas', 'HH24:MI');

  INSERT INTO public.payments (
    payment_date,
    payment_time,
    patient_id,
    therapist_id,
    budget_id,
    appointment_id,
    concept,
    concept_type,
    sessions_count,
    line_items,
    payment_splits,
    method_name,
    currency,
    amount_usd,
    amount_bs,
    exchange_rate,
    reference
  ) VALUES (
    CURRENT_DATE,
    v_time_str,
    p_patient_id,
    p_therapist_id,
    p_budget_id,
    p_appointment_id,
    p_concept,
    p_concept_type,
    COALESCE(p_sessions_count, 0),
    COALESCE(p_line_items, '[]'::jsonb),
    COALESCE(p_payment_splits, '[]'::jsonb),
    p_method_name,
    p_currency,
    p_amount_usd,
    p_amount_bs,
    p_exchange_rate,
    p_reference
  )
  RETURNING id INTO v_payment_id;

  RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_payment_atomic(uuid, uuid, uuid, uuid, text, text, integer, jsonb, jsonb, text, text, numeric, numeric, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_payment_atomic(uuid, uuid, uuid, uuid, text, text, integer, jsonb, jsonb, text, text, numeric, numeric, numeric, text) TO authenticated;
