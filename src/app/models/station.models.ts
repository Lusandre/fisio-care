import { MobilityLevel } from './clinic.models';
export type { MobilityLevel };

export type StationId =
  | 'camilla-1'
  | 'camilla-2'
  | 'camilla-3'
  | 'camilla-4'
  | 'camilla-5'
  | 'camilla-6'
  | 'camilla-7'
  | 'camilla-8';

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
  appointmentId: string | null;
  therapistId: string | null;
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
  cedula?: string;
  phone: string;
  shortDiagnosis: string;
  affectedZone: string;
  assignedTherapistId?: string;
  assignedTherapist: string;
  appointmentTime?: string;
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

export interface StationSessionDraft {
  patientId: string;
  painScale: number; // 1 - 10
  mobilityLevel: MobilityLevel;
  clinicalNotes: string;
  appliedTherapies: AppliedTherapy[];
}

export interface StationPersistedState {
  stations: Station[];
  patients: WaitingRoomPatient[];
  selectedPatientId: string | null;
  drafts: Record<string, StationSessionDraft>;
}
