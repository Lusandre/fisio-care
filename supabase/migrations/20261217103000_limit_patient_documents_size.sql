-- Enforce 1.5 MB (1,572,864 bytes) file size limit on patient-documents bucket

UPDATE storage.buckets
SET file_size_limit = 1572864
WHERE id = 'patient-documents';
