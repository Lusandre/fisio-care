-- Migration: station_eight_beds
-- Configura 8 camillas activas (camilla-1 .. camilla-8) y elimina 'gimnasio'.

DELETE FROM public.stations
WHERE id = 'gimnasio';

INSERT INTO public.stations (id, name, short_label, status, patient_id, appointment_id, therapist_id, started_at)
VALUES
  ('camilla-1', 'Camilla 1', 'C1', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-2', 'Camilla 2', 'C2', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-3', 'Camilla 3', 'C3', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-4', 'Camilla 4', 'C4', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-5', 'Camilla 5', 'C5', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-6', 'Camilla 6', 'C6', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-7', 'Camilla 7', 'C7', 'Libre', NULL, NULL, NULL, NULL),
  ('camilla-8', 'Camilla 8', 'C8', 'Libre', NULL, NULL, NULL, NULL)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  short_label = EXCLUDED.short_label;
