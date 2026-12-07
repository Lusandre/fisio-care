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

export type CurrencyCode = 'USD' | 'Bs';

export type PaymentMethodName =
  | 'Efectivo USD'
  | 'Zelle'
  | 'Binance USDT'
  | 'Pago Móvil'
  | 'Punto de Venta'
  | 'Efectivo Bs';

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

export interface Patient {
  id: string;
  fullName: string;
  cedula: string;
  phone: string;
  email?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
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

export interface SessionEvolution {
  id: string;
  appointmentId?: string;
  patientId: string;
  therapistId: string;
  date: string;
  painScale: number; // 1-10
  mobilityLevel: MobilityLevel;
  mobilityNotes: string;
  clinicalNotes: string;
  homeRoutine: AssignedExercise[];
}

export interface PaymentMethodConfig {
  id: string;
  name: PaymentMethodName;
  currency: CurrencyCode;
  requiresReference: boolean;
}

export interface PaymentRecord {
  id: string;
  date: string;
  time: string;
  patientId: string;
  concept: string;
  conceptType: 'Cita individual' | 'Paquete 10 sesiones';
  appointmentId?: string;
  methodId: string;
  methodName: PaymentMethodName;
  currency: CurrencyCode;
  amountUsd: number;
  amountBs: number;
  exchangeRate: number;
  reference?: string;
}

export type ExchangeRateSource = 'dolarapi' | 'manual';

export interface ExchangeRateRecord {
  id: string;
  currency: string;
  rate: number;
  source: ExchangeRateSource;
  recordedAt: string;
}

export interface ClinicPersistedState {
  patients: Patient[];
  therapists: Therapist[];
  appointments: Appointment[];
  evolutions: SessionEvolution[];
  payments: PaymentRecord[];
  bcvRate: number;
  bcvUpdatedAt?: string | null;
  bcvSource?: ExchangeRateSource;
}
