export type AppointmentStatus =
  | 'Pendiente'
  | 'Confirmada'
  | 'En sala'
  | 'Completada'
  | 'Cancelada'
  | 'No asistió';

export type AppointmentType =
  | 'Primera valoración'
  | 'Sesión de terapia'
  | 'Reevaluación';

export type TherapyType =
  | 'Fisioterapia'
  | 'Fisiatría'
  | 'Láser'
  | 'Ondas de choque'
  | 'Tecarterapia'
  | 'Descarga muscular'
  | 'Traumatológica'
  | 'Deportiva'
  | 'Neurológica'
  | 'Electroterapia'
  | 'Terapia Manual';

export type Laterality = 'Izquierda' | 'Derecha' | 'Bilateral';

export type AdmissionOrigin = 'Remisión médica' | 'Particular';

export type MobilityLevel =
  | 'Muy limitada'
  | 'Moderada'
  | 'Funcional'
  | 'Completa';

export type CurrencyCode = 'USD' | 'Bs' | 'Mixto';

export type PaymentMethodName =
  | 'Efectivo USD'
  | 'Zelle'
  | 'Binance USDT'
  | 'Pago Móvil'
  | 'Transferencia Bancaria'
  | 'Efectivo Bs';

export type PaymentConceptType =
  | 'Cita individual'
  | 'Paquete 10 sesiones'
  | 'Sesión / Adelanto'
  | 'Tratamiento adicional'
  | 'Sesiones + Adicionales'
  | 'Abono a presupuesto'
  | 'Presupuesto completo';

export interface PatientPackage {
  id: string;
  name: string;
  totalSessions: number;
  remainingSessions: number;
  priceUsd: number;
  purchasedAt: string;
}

export interface AffectedZone {
  zoneId: string;
  zoneName: string;
  laterality: Laterality;
}

export interface ClinicalAssessment {
  weightKg: number;
  heightCm: number;
  origin: AdmissionOrigin;
  medicalDiagnosis: string;
  mainSymptom: string;
  affectedZones: AffectedZone[];
  updatedAt: string;
}

export type DocumentType = 'V' | 'E';
export type PatientProfileStatus = 'quick' | 'complete';
export type PatientDominantHand = 'Diestro' | 'Zurdo' | 'Ambidiestro';
export type PatientCareStatus = 'active' | 'discharged';
export type DischargeReason =
  | 'Alta terapéutica'
  | 'Alta voluntaria'
  | 'Referido a especialista'
  | 'Otro';

export const DISCHARGE_REASONS: readonly DischargeReason[] = [
  'Alta terapéutica',
  'Alta voluntaria',
  'Referido a especialista',
  'Otro',
];

export const CLINICAL_DISCHARGE_REASONS: readonly DischargeReason[] = [
  'Alta terapéutica',
  'Referido a especialista',
];

export const RECEPTION_DISCHARGE_REASONS: readonly DischargeReason[] = [
  'Alta voluntaria',
  'Otro',
];

export interface PatientEpisode {
  id: string;
  patientId: string;
  episodeNumber: number;
  reason: string;
  medicalHistoryNumber?: string | null;
  status: PatientCareStatus;
  openedAt: string; // YYYY-MM-DD
  closedAt?: string | null;
  dischargeReason?: DischargeReason | null;
  dischargeNotes?: string | null;
  dischargedBy?: string | null;
  forfeitedSessions?: number;
}

export interface PatientVisitStats {
  totalVisits: number;
  totalEpisodes: number;
  dischargedEpisodes: number;
  lastVisitDate: string | null;
  visitsByEpisodeId: ReadonlyMap<string, number>;
}

export interface Patient {
  id: string;
  profileStatus?: PatientProfileStatus;
  careStatus?: PatientCareStatus;
  activeEpisodeId?: string | null;
  dischargedAt?: string | null;
  dischargeReason?: DischargeReason | null;
  dischargeNotes?: string | null;
  fullName: string;
  isMinorWithoutId?: boolean;
  documentType?: DocumentType | null;
  documentNumber?: string | null;
  representativeName?: string | null;
  representativeDocumentType?: DocumentType | null;
  representativeDocumentNumber?: string | null;
  cedula: string;
  phone: string;
  homePhone?: string;
  email?: string;
  birthDate?: string;
  dominantHand?: PatientDominantHand;
  occupation?: string;
  address?: string;
  referredBy?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  activePackage: PatientPackage | null;
  clinicalAssessment: ClinicalAssessment;
}

export interface Therapist {
  id: string;
  fullName: string;
  specialty: string;
  avatarInitials: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  therapistId: string;
  episodeId?: string | null;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes?: number; // default 60
  type: AppointmentType;
  therapyType: TherapyType;
  status: AppointmentStatus;
  notes?: string;
  packageDeducted?: boolean;
}

export interface AnatomicalZone {
  id: string;
  name: string;
  region: string;
}

export interface ExerciseCatalogItem {
  id: string;
  name: string;
  category: string;
  defaultSets: number;
  defaultReps: string;
  instructions: string;
}

export interface AssignedExercise {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
  notes: string;
}

export interface AppliedSessionTherapy {
  optionId: string;
  name: string;
  category?: string;
  hasAdditionalCharge: boolean;
  zone?: string;
  parameters?: string;
}

export interface SessionEvolution {
  id: string;
  appointmentId?: string;
  patientId: string;
  therapistId: string;
  episodeId?: string | null;
  date: string;
  painScale: number; // 1-10
  mobilityLevel: MobilityLevel;
  mobilityNotes: string;
  clinicalNotes: string;
  appliedTherapies?: AppliedSessionTherapy[];
  homeRoutine: AssignedExercise[];
}

export interface PaymentMethodConfig {
  id: string;
  name: PaymentMethodName;
  currency: 'USD' | 'Bs';
  requiresReference: boolean;
}

export interface PaymentLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceUsd: number;
  kind: 'session' | 'extra' | 'budget';
}

export interface PaymentSplitItem {
  id: string;
  methodId: string;
  methodName: PaymentMethodName;
  currency: 'USD' | 'Bs';
  amountUsd: number;
  amountBs: number;
  reference?: string;
}

export interface PaymentRecord {
  id: string;
  date: string;
  time: string;
  patientId: string;
  therapistId?: string | null;
  budgetId?: string | null;
  concept: string;
  conceptType: PaymentConceptType;
  sessionsCount?: number;
  lineItems?: PaymentLineItem[];
  paymentSplits?: PaymentSplitItem[];
  appointmentId?: string;
  methodId: string;
  methodName: string;
  currency: CurrencyCode;
  amountUsd: number;
  amountBs: number;
  exchangeRate: number;
  reference?: string;
  status?: 'active' | 'voided';
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
}

export type ExchangeRateSource = 'dolarapi' | 'manual';

export interface ExchangeRateRecord {
  id: string;
  currency: string;
  rate: number;
  source: ExchangeRateSource;
  recordedAt: string;
}

export interface PatientExtraBalance {
  key: string;
  label: string;
  paid: number;
  used: number;
  balance: number; // paid - used (>0 a favor, <0 pendiente)
}

export interface PatientTreatmentBalance {
  sessionsPaid: number;
  sessionsUsed: number;
  sessionsBalance: number; // paid - used
  extras: PatientExtraBalance[];
  hasPositiveBalance: boolean;
}

export function normalizeExtraTreatment(raw: string): { key: string; label: string } {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (clean.includes('onda') && clean.includes('choque')) {
    return { key: 'ondas-choque', label: 'Ondas de Choque' };
  }
  if (clean.includes('tecar') || clean.includes('radiofrecuencia')) {
    return { key: 'tecarterapia', label: 'Tecarterapia' };
  }
  if (clean.includes('laser')) {
    return { key: 'laser-alta', label: 'Láser Alta Potencia' };
  }
  if (clean.includes('puncion')) {
    return { key: 'puncion-seca', label: 'Punción Seca' };
  }
  const fallbackKey = clean.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'extra';
  return { key: fallbackKey, label: raw.trim() || 'Tratamiento adicional' };
}

export interface ClinicPersistedState {
  patients: Patient[];
  therapists: Therapist[];
  appointments: Appointment[];
  evolutions: SessionEvolution[];
  payments: PaymentRecord[];
  episodes?: PatientEpisode[];
  bcvRate: number;
  bcvUpdatedAt?: string | null;
  bcvSource?: ExchangeRateSource;
}
