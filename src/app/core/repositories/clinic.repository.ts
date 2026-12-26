import { InjectionToken, inject } from '@angular/core';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AssignedExercise,
  ClinicalAssessment,
  ClinicPersistedState,
  CurrencyCode,
  DocumentType,
  ExchangeRateRecord,
  MobilityLevel,
  Patient,
  PatientDominantHand,
  PaymentConceptType,
  PaymentLineItem,
  PaymentRecord,
  PaymentSplitItem,
  SessionEvolution,
  TherapyType,
} from '../../models/clinic.models';
import { SupabaseClinicRepository } from './supabase/supabase-clinic.repository';

export interface CreatePatientDto {
  fullName: string;
  isMinorWithoutId: boolean;
  documentType?: DocumentType | null;
  documentNumber?: string | null;
  representativeName?: string | null;
  representativeDocumentType?: DocumentType | null;
  representativeDocumentNumber?: string | null;
  phone: string;
  email?: string;
}

export interface CompletePatientProfileDto {
  fullName?: string;
  phone?: string;
  homePhone?: string;
  email?: string;
  birthDate: string;
  dominantHand: PatientDominantHand;
  occupation: string;
  address: string;
  referredBy?: string;
}

export interface UpdatePatientBasicInfoDto {
  fullName: string;
  phone: string;
  email?: string;
  address?: string | null;
  representativeName?: string | null;
  representativeDocumentType?: DocumentType | null;
  representativeDocumentNumber?: string | null;
}

export interface CreateAppointmentDto {
  patientId: string;
  therapistId: string;
  date: string;
  time: string;
  durationMinutes?: number;
  type: AppointmentType;
  therapyType: TherapyType;
  notes?: string;
}

export type UpdateAppointmentDto = CreateAppointmentDto;

export interface RescheduleAppointmentDto {
  date: string;
  time: string;
  durationMinutes?: number;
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
  therapistId?: string | null;
  budgetId?: string | null;
  concept: string;
  conceptType: PaymentConceptType;
  sessionsCount?: number;
  lineItems?: PaymentLineItem[];
  paymentSplits?: PaymentSplitItem[];
  appointmentId?: string;
  methodName: string;
  currency: CurrencyCode;
  amountUsd: number;
  amountBs: number;
  exchangeRate: number;
  reference?: string;
}

export interface ClinicRepository {
  loadSnapshot(): Promise<ClinicPersistedState>;
  createPatient(dto: CreatePatientDto): Promise<Patient>;
  completePatientProfile(patientId: string, dto: CompletePatientProfileDto): Promise<Patient>;
  updatePatientBasicInfo(patientId: string, dto: UpdatePatientBasicInfoDto): Promise<Patient>;
  updateAssessment(patientId: string, assessment: ClinicalAssessment): Promise<void>;
  createAppointment(dto: CreateAppointmentDto): Promise<Appointment>;
  updateAppointment(appointmentId: string, dto: UpdateAppointmentDto): Promise<Appointment>;
  rescheduleAppointment(
    appointmentId: string,
    dto: RescheduleAppointmentDto,
  ): Promise<Appointment>;
  getAppointmentsByRange(startDate: string, endDate: string): Promise<Appointment[]>;
  updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
  ): Promise<{ packageDeducted: boolean }>;
  saveEvolution(dto: CreateEvolutionDto): Promise<SessionEvolution>;
  recordPayment(dto: CreatePaymentDto): Promise<PaymentRecord>;
  voidPayment(paymentId: string, reason: string): Promise<PaymentRecord>;
  getLatestExchangeRate(currency?: string): Promise<ExchangeRateRecord | null>;
  insertManualExchangeRate(rate: number, currency?: string): Promise<ExchangeRateRecord>;
  updateBcvRate(rate: number): Promise<void>;
}

export const CLINIC_REPOSITORY = new InjectionToken<ClinicRepository>(
  'CLINIC_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseClinicRepository),
  },
);
