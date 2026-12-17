-- Create public.service_prices table for configurable session and extra therapy prices

CREATE TABLE IF NOT EXISTS public.service_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_key text UNIQUE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('sesion', 'adicional')),
  description text NOT NULL DEFAULT '',
  price_usd numeric(10, 2) NOT NULL CHECK (price_usd >= 0),
  is_separate_from_conventional boolean NOT NULL DEFAULT false,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_prices_category_sort
  ON public.service_prices (category, sort_order, created_at);

INSERT INTO public.service_prices (
  service_key,
  name,
  category,
  description,
  price_usd,
  is_separate_from_conventional,
  is_system,
  is_active,
  sort_order
)
VALUES
  (
    'sesiones-fisioterapia',
    'Sesión de Fisioterapia',
    'sesion',
    'Sesión convencional de fisioterapia y rehabilitación.',
    30.00,
    false,
    true,
    true,
    1
  ),
  (
    'ondas-choque',
    'Ondas de Choque',
    'adicional',
    'Aplicación de Onda de Choque.',
    80.00,
    true,
    true,
    true,
    2
  ),
  (
    'tecarterapia',
    'Tecarterapia (Radiofrecuencia Selectiva)',
    'adicional',
    'Aplicación de Tecarterapia Radiofrecuencia Selectiva.',
    50.00,
    true,
    true,
    true,
    3
  ),
  (
    'laser-alta',
    'Láser de Alta Potencia',
    'adicional',
    'Aplicación de Láser de Alta Potencia.',
    40.00,
    true,
    true,
    true,
    4
  ),
  (
    'puncion-seca',
    'Punción Seca',
    'adicional',
    'Aplicación de Punción Seca.',
    35.00,
    true,
    true,
    true,
    5
  )
ON CONFLICT (service_key) DO NOTHING;

ALTER TABLE public.service_prices ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'service_prices'
      AND policyname = 'Authenticated staff can view service prices'
  ) THEN
    CREATE POLICY "Authenticated staff can view service prices"
      ON public.service_prices
      FOR SELECT
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta', 'pasante']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'service_prices'
      AND policyname = 'Admin and reception can insert service prices'
  ) THEN
    CREATE POLICY "Admin and reception can insert service prices"
      ON public.service_prices
      FOR INSERT
      TO authenticated
      WITH CHECK (
        private.current_user_role() = ANY (ARRAY['admin', 'recepcion'])
        AND is_system = false
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'service_prices'
      AND policyname = 'Admin and reception can update service prices'
  ) THEN
    CREATE POLICY "Admin and reception can update service prices"
      ON public.service_prices
      FOR UPDATE
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion']))
      WITH CHECK (private.current_user_role() = ANY (ARRAY['admin', 'recepcion']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'service_prices'
      AND policyname = 'Admin and reception can delete custom service prices'
  ) THEN
    CREATE POLICY "Admin and reception can delete custom service prices"
      ON public.service_prices
      FOR DELETE
      TO authenticated
      USING (
        private.current_user_role() = ANY (ARRAY['admin', 'recepcion'])
        AND is_system = false
      );
  END IF;
END
$$;
