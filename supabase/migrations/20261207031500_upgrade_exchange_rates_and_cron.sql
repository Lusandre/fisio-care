-- Migration: upgrade_exchange_rates_and_cron
-- Evoluciona public.exchange_rates para soportar múltiples divisas (USD_BCV, EUR_BCV),
-- trazabilidad de fuente ('dolarapi' | 'manual'), índice compuesto para consulta O(1)
-- de la última tasa hábil y políticas RLS estrictas.

-- 1. Crear tabla si no existe (entornos limpios)
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  currency text NOT NULL DEFAULT 'USD_BCV',
  rate numeric(12, 4) NOT NULL CHECK (rate > 0),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('dolarapi', 'manual')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL DEFAULT auth.uid()
);

-- 2. Migrar columnas si la tabla provenía del esquema inicial (rate_bs_per_usd / created_at)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'exchange_rates'
      AND column_name = 'rate_bs_per_usd'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'exchange_rates'
      AND column_name = 'rate'
  ) THEN
    ALTER TABLE public.exchange_rates RENAME COLUMN rate_bs_per_usd TO rate;
  END IF;
END $$;

ALTER TABLE public.exchange_rates
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD_BCV',
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS recorded_at timestamptz NOT NULL DEFAULT now();

-- Ajustar precisión numérica de rate y restricciones
ALTER TABLE public.exchange_rates
  ALTER COLUMN rate TYPE numeric(12, 4) USING rate::numeric(12, 4);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'exchange_rates'
      AND column_name = 'created_at'
  ) THEN
    UPDATE public.exchange_rates
    SET recorded_at = created_at
    WHERE recorded_at IS NULL OR recorded_at > created_at;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'exchange_rates_rate_positive_check'
      AND conrelid = 'public.exchange_rates'::regclass
  ) THEN
    ALTER TABLE public.exchange_rates
      ADD CONSTRAINT exchange_rates_rate_positive_check CHECK (rate > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'exchange_rates_source_check'
      AND conrelid = 'public.exchange_rates'::regclass
  ) THEN
    ALTER TABLE public.exchange_rates
      ADD CONSTRAINT exchange_rates_source_check CHECK (source IN ('dolarapi', 'manual'));
  END IF;
END $$;

-- 3. Índice compuesto para lectura instantánea de la última tasa válida por divisa
CREATE INDEX IF NOT EXISTS idx_exchange_rates_currency_recorded_at
  ON public.exchange_rates (currency, recorded_at DESC);

-- 4. Seguridad: habilitar RLS y definir políticas
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON public.exchange_rates TO authenticated;

DROP POLICY IF EXISTS "Authenticated staff can view exchange rates" ON public.exchange_rates;
DROP POLICY IF EXISTS "Authenticated users can view exchange rates" ON public.exchange_rates;
CREATE POLICY "Authenticated users can view exchange rates"
  ON public.exchange_rates
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Reception and admin can insert exchange rates" ON public.exchange_rates;
CREATE POLICY "Reception and admin can insert exchange rates"
  ON public.exchange_rates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    private.current_user_role() = ANY (ARRAY['admin'::text, 'recepcion'::text])
  );

-- 5. Habilitar extensiones necesarias para el cron diario de sincronización
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
