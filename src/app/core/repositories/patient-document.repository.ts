import { InjectionToken, inject } from '@angular/core';
import {
  CreatePatientDocumentDto,
  PatientDocument,
} from '../../models/patient-document.models';
import { SupabasePatientDocumentRepository } from './supabase/supabase-patient-document.repository';

export interface PatientDocumentRepository {
  listByPatient(patientId: string): Promise<PatientDocument[]>;
  uploadDocument(dto: CreatePatientDocumentDto, fileBlob: Blob): Promise<PatientDocument>;
  getSignedUrl(storagePath: string, expiresInSeconds?: number): Promise<string>;
  deleteDocument(doc: PatientDocument): Promise<void>;
}

export const PATIENT_DOCUMENT_REPOSITORY = new InjectionToken<PatientDocumentRepository>(
  'PATIENT_DOCUMENT_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabasePatientDocumentRepository),
  },
);
