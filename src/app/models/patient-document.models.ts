export const MAX_PATIENT_DOCUMENT_BYTES = 1_572_864; // 1.5 MB

export type PatientDocumentCategory = 'recipe' | 'informe' | 'estudio' | 'otro';

export interface PatientDocumentCategoryMeta {
  id: PatientDocumentCategory;
  label: string;
}

export const PATIENT_DOCUMENT_CATEGORIES: readonly PatientDocumentCategoryMeta[] = [
  { id: 'recipe', label: 'Récipe / Orden médica' },
  { id: 'informe', label: 'Informe médico' },
  { id: 'estudio', label: 'Estudio / Imagen' },
  { id: 'otro', label: 'Otro documento' },
];

export interface PatientDocument {
  id: string;
  patientId: string;
  historyNumber: string | null;
  title: string;
  category: PatientDocumentCategory;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  originalWidth: number | null;
  originalHeight: number | null;
  processedWidth: number | null;
  processedHeight: number | null;
  createdAt: string;
}

export interface CreatePatientDocumentDto {
  patientId: string;
  historyNumber: string | null;
  title: string;
  category: PatientDocumentCategory;
  mimeType: string;
  originalWidth?: number | null;
  originalHeight?: number | null;
  processedWidth?: number | null;
  processedHeight?: number | null;
}

export interface ProcessedDocumentImage {
  blob: Blob;
  mimeType: 'image/webp';
  originalSizeBytes: number;
  processedSizeBytes: number;
  originalWidth: number;
  originalHeight: number;
  processedWidth: number;
  processedHeight: number;
}
