-- Create public.message_templates table for configurable appointment confirmation & WhatsApp templates

CREATE TABLE IF NOT EXISTS public.message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text UNIQUE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('confirmacion_cita', 'whatsapp')),
  description text NOT NULL DEFAULT '',
  body text NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_message_templates_category_sort
  ON public.message_templates (category, sort_order, created_at);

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
VALUES
  (
    'appointment_confirmation',
    'Confirmación de cita',
    'confirmacion_cita',
    'Mensaje principal para solicitar o confirmar la asistencia del paciente a su cita.',
    'Hola {{paciente}}, te escribimos de {{clinica}} para confirmar tu cita de {{terapia}} el {{fecha}} a las {{hora}} con {{terapeuta}}. Por favor responde SÍ para confirmar tu asistencia.',
    true,
    true,
    1
  ),
  (
    'appointment_reminder',
    'Recordatorio de cita',
    'confirmacion_cita',
    'Recordatorio amigable antes de la sesión programada.',
    'Hola {{paciente}}, te recordamos tu cita de {{terapia}} en {{clinica}} para el {{fecha}} a las {{hora}} con {{terapeuta}}. ¡Te esperamos!',
    true,
    true,
    2
  ),
  (
    'appointment_reschedule',
    'Reprogramación de cita',
    'confirmacion_cita',
    'Aviso cuando se modifica la fecha, hora o fisioterapeuta de una cita.',
    'Hola {{paciente}}, te informamos desde {{clinica}} que tu cita fue actualizada para el {{fecha}} a las {{hora}} con {{terapeuta}}. Si necesitas otro horario, escríbenos por aquí.',
    true,
    true,
    3
  ),
  (
    'whatsapp_general',
    'Seguimiento por WhatsApp',
    'whatsapp',
    'Mensaje rápido de contacto o seguimiento post-sesión con el paciente.',
    'Hola {{paciente}}, te saludamos desde {{clinica}}. ¿Cómo te has sentido después de tu última sesión?',
    true,
    true,
    4
  )
ON CONFLICT (template_key) DO NOTHING;

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'message_templates'
      AND policyname = 'Authenticated staff can view message templates'
  ) THEN
    CREATE POLICY "Authenticated staff can view message templates"
      ON public.message_templates
      FOR SELECT
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta', 'pasante']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'message_templates'
      AND policyname = 'Admin and reception can insert message templates'
  ) THEN
    CREATE POLICY "Admin and reception can insert message templates"
      ON public.message_templates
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
      AND tablename = 'message_templates'
      AND policyname = 'Admin and reception can update message templates'
  ) THEN
    CREATE POLICY "Admin and reception can update message templates"
      ON public.message_templates
      FOR UPDATE
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion']))
      WITH CHECK (private.current_user_role() = ANY (ARRAY['admin', 'recepcion']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'message_templates'
      AND policyname = 'Admin and reception can delete custom message templates'
  ) THEN
    CREATE POLICY "Admin and reception can delete custom message templates"
      ON public.message_templates
      FOR DELETE
      TO authenticated
      USING (
        private.current_user_role() = ANY (ARRAY['admin', 'recepcion'])
        AND is_system = false
      );
  END IF;
END
$$;
