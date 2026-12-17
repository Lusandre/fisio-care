-- Create private Supabase Storage bucket and metadata table for patient documents (recipes, reports, studies)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'patient-documents',
  'patient-documents',
  false,
  10485760,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS public.patient_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  history_number text NULL,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('recipe', 'informe', 'estudio', 'otro')),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0),
  original_width integer NULL,
  original_height integer NULL,
  processed_width integer NULL,
  processed_height integer NULL,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_documents_patient_created
  ON public.patient_documents (patient_id, created_at DESC);

ALTER TABLE public.patient_documents ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'patient_documents'
      AND policyname = 'Authenticated staff can view patient documents'
  ) THEN
    CREATE POLICY "Authenticated staff can view patient documents"
      ON public.patient_documents
      FOR SELECT
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta', 'pasante']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'patient_documents'
      AND policyname = 'Staff can insert patient documents'
  ) THEN
    CREATE POLICY "Staff can insert patient documents"
      ON public.patient_documents
      FOR INSERT
      TO authenticated
      WITH CHECK (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'patient_documents'
      AND policyname = 'Staff can delete patient documents'
  ) THEN
    CREATE POLICY "Staff can delete patient documents"
      ON public.patient_documents
      FOR DELETE
      TO authenticated
      USING (private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta']));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Authenticated staff can read patient-documents objects'
  ) THEN
    CREATE POLICY "Authenticated staff can read patient-documents objects"
      ON storage.objects
      FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'patient-documents'
        AND private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta', 'pasante'])
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Staff can upload patient-documents objects'
  ) THEN
    CREATE POLICY "Staff can upload patient-documents objects"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'patient-documents'
        AND private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta'])
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Staff can delete patient-documents objects'
  ) THEN
    CREATE POLICY "Staff can delete patient-documents objects"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'patient-documents'
        AND private.current_user_role() = ANY (ARRAY['admin', 'recepcion', 'fisioterapeuta'])
      );
  END IF;
END
$$;
