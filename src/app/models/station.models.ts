import { MobilityLevel } from './clinic.models';

export type StationId = 'camilla-1' | 'camilla-2' | 'camilla-3' | 'gimnasio';

export type StationStatus = 'Libre' | 'Ocupada';

export type TherapyCategory =
  | 'Agentes Físicos / Electroterapia'
  | 'Alta Tecnología'
  | 'Terapia Manual y Vendajes';

export interface Station {
  id: StationId;
  name: string;
  shortLabel: string;
  status: StationStatus;
  patientId: string | null;
  therapistName: string | null;
  startedAtMs: number | null;
}

export interface StationPackageInfo {
  name: string;
  currentSession: number;
  totalSessions: number;
  remainingSessions: number;
}

export interface WaitingRoomPatient {
  id: string;
  clinicPatientId?: string;
  appointmentId?: string;
  fullName: string;
  age: number;
  phone: string;
  shortDiagnosis: string;
  affectedZone: string;
  assignedTherapist: string;
  packageInfo: StationPackageInfo | null;
  queueStatus: 'En espera' | 'En camilla' | 'Finalizado';
}

export interface TherapyOption {
  id: string;
  name: string;
  category: TherapyCategory;
  hasAdditionalCharge: boolean;
  defaultParamHint: string;
}

export interface AppliedTherapy {
  optionId: string;
  name: string;
  category: TherapyCategory;
  hasAdditionalCharge: boolean;
  zone: string;
  parameters: string;
}

export interface HomeExerciseOption {
  id: string;
  name: string;
  defaultSets: number;
  defaultReps: string;
}

export interface HomeExerciseDraft {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
}

export interface StationSessionDraft {
  patientId: string;
  painScale: number; // 1 - 10
  mobilityLevel: MobilityLevel;
  clinicalNotes: string;
  appliedTherapies: AppliedTherapy[];
  homeExercises: HomeExerciseDraft[];
}

export interface CompletedSessionSummary {
  patientName: string;
  patientPhone: string;
  stationName: string;
  durationFormatted: string;
  painScale: number;
  mobilityLevel: MobilityLevel;
  appliedTherapies: AppliedTherapy[];
  homeExercises: HomeExerciseDraft[];
  hasAdditionalTechCharge: boolean;
  additionalTechNames: string[];
  remainingPackageSessions: number | null;
  totalPackageSessions: number | null;
  whatsAppUrl: string;
}

export interface StationPersistedState {
  stations: Station[];
  patients: WaitingRoomPatient[];
  drafts: Record<string, StationSessionDraft>;
  selectedPatientId: string | null;
}
