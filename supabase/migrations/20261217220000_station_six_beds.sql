-- Update clinic station capacity from 8 beds to 6 beds (camilla-1 .. camilla-6)

DELETE FROM public.stations
WHERE id IN ('camilla-7', 'camilla-8');
