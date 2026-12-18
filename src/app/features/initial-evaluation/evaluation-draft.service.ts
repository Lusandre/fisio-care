import { Injectable } from '@angular/core';
import type { ClinicalTestResult } from '../../models/clinical-tests.models';
import {
  AmaMeasurement,
  CedulaPrefix,
  DominantHand,
  ExamLaterality,
  PainDepth,
  PainPhase,
  SpecialTestItem,
} from './initial-evaluation.models';

const DRAFT_STORAGE_PREFIX = 'fisio_eval_draft_v1_';

export interface InitialEvaluationDraft {
  savedAt: string;
  currentStep: number;
  step1: {
    historyNumber: string;
    admissionDate: string;
    fullName: string;
    cedulaPrefix: CedulaPrefix;
    cedulaNumber: string;
    birthDate: string;
    dominantHand: DominantHand;
    occupation: string;
    mobilePhone: string;
    address: string;
    email: string;
    referredBy: string;
  };
  step2: {
    medicalDiagnosis: string;
    personalHistoryTags: string[];
    personalHistoryNotes: string;
    pharmacologicalTags: string[];
    pharmacologicalNotes: string;
    anamnesis: string;
  };
  step3: {
    affectedZones: string[];
    evaIntensity: number | null;
    painDepth: PainDepth | null;
    painPhase: PainPhase | null;
    painTypes: string[];
    anomalousSensations: string[];
    painBehaviorTags: string[];
    painBehaviorNotes: string;
    interruptsSleep: boolean;
    sleepNotes: string;
    aggravatingFactors: string[];
    mitigatingFactors: string[];
    functionalLimitations: string[];
  };
  step4: {
    paraclinicalTags: string[];
    paraclinicalNotes: string;
    paraclinicalDetails?: Record<string, string>;
    gaitPostureTags: string[];
    gaitPostureNotes: string;
    amaConserved: boolean;
    amaMeasurements: (Omit<AmaMeasurement, 'laterality'> & { laterality?: ExamLaterality | '' })[];
    palpationTags: string[];
    palpationNotes: string;
    specialTests: (Omit<SpecialTestItem, 'laterality'> & { laterality?: ExamLaterality | '' })[];
    examResults?: ClinicalTestResult[];
    neurologicalTags: string[];
    neurologicalNotes: string;
  };
  step5?: {
    functionalDiagnosis: string;
    suggestedTherapies: string[];
    recommendedSessions: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class EvaluationDraftService {
  private storageKey(historyNumber?: string | null): string {
    return `${DRAFT_STORAGE_PREFIX}${historyNumber ?? 'new'}`;
  }

  save(historyNumber: string | null | undefined, draft: Omit<InitialEvaluationDraft, 'savedAt'>): string | null {
    const savedAt = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const payload: InitialEvaluationDraft = {
      ...draft,
      savedAt,
    };

    try {
      localStorage.setItem(this.storageKey(historyNumber), JSON.stringify(payload));
      return savedAt;
    } catch {
      return null;
    }
  }

  load(historyNumber?: string | null): Partial<InitialEvaluationDraft> | null {
    try {
      const raw = localStorage.getItem(this.storageKey(historyNumber));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<InitialEvaluationDraft>;
      if (!parsed || !parsed.step1 || !parsed.step2 || !parsed.step3 || !parsed.step4) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clear(historyNumber?: string | null): void {
    try {
      localStorage.removeItem(this.storageKey(historyNumber));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }
}
