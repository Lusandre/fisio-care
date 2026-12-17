import { InjectionToken, inject } from '@angular/core';
import { InitialEvaluationRecord } from '../../features/initial-evaluation/initial-evaluation.models';
import { SupabaseMedicalHistoryRepository } from './supabase/supabase-medical-history.repository';

export abstract class MedicalHistoryRepository {
  abstract loadAll(): Promise<InitialEvaluationRecord[]>;
  abstract upsert(record: InitialEvaluationRecord): Promise<InitialEvaluationRecord>;
}

export const MEDICAL_HISTORY_REPOSITORY = new InjectionToken<MedicalHistoryRepository>(
  'MEDICAL_HISTORY_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseMedicalHistoryRepository),
  },
);
