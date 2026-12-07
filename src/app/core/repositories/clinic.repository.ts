import { InjectionToken } from '@angular/core';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AssignedExercise,
  ClinicalAssessment,
  ClinicPersistedState,
  CurrencyCode,
  ExchangeRateRecord,
  MobilityLevel,
  Patient,
  PaymentMethodName,
  PaymentRecord,
  SessionEvolution,
  TherapyType,
} from '../../models/clinic.models';

export interface CreatePatientDto {
  fullName: string;
  cedula: string;
  phone: string;
  email?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

export interface CreateAppointmentDto {
  patientId: string;
  therapistId: string;
  date: string;
  time: string;
  type: AppointmentType;
  therapyType: TherapyType;
  notes?: string;
}

export interface CreateEvolutionDto {
  appointmentId?: string;
  patientId: string;
  therapistId: string;
  painScale: number;
  mobilityLevel: MobilityLevel;
  mobilityNotes: string;
  clinicalNotes: string;
  homeRoutine: AssignedExercise[];
  completeAppointment: boolean;
}

export interface CreatePaymentDto {
  patientId: string;
  concept: string;
  conceptType: 'Cita individual' | 'Paquete 10 sesiones';
  appointmentId?: string;
  methodName: PaymentMethodName;
  currency: CurrencyCode;
  amountUsd: number;
  amountBs: number;
  exchangeRate: number;
  reference?: string;
}

export interface ClinicRepository {
  loadSnapshot(): Promise<ClinicPersistedState>;
  createPatient(dto: CreatePatientDto): Promise<Patient>;
  updateAssessment(patientId: string, assessment: ClinicalAssessment): Promise<void>;
  createAppointment(dto: CreateAppointmentDto): Promise<Appointment>;
  updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
  ): Promise<{ packageDeducted: boolean }>;
  saveEvolution(dto: CreateEvolutionDto): Promise<SessionEvolution>;
  recordPayment(dto: CreatePaymentDto): Promise<PaymentRecord>;
  getLatestExchangeRate(currency?: string): Promise<ExchangeRateRecord | null>;
  insertManualExchangeRate(rate: number, currency?: string): Promise<ExchangeRateRecord>;
  updateBcvRate(rate: number): Promise<void>;
}

export const CLINIC_REPOSITORY = new InjectionToken<ClinicRepository>(
  'CLINIC_REPOSITORY',
);
