import { Injectable, inject } from '@angular/core';
import {
  AdmissionOrigin,
  AffectedZone,
  AppliedSessionTherapy,
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AssignedExercise,
  ClinicalAssessment,
  ClinicPersistedState,
  CurrencyCode,
  DischargeReason,
  DocumentType,
  ExchangeRateRecord,
  ExchangeRateSource,
  MobilityLevel,
  Patient,
  PatientCareStatus,
  PatientDominantHand,
  PatientEpisode,
  PatientPackage,
  PatientProfileStatus,
  PaymentConceptType,
  PaymentLineItem,
  PaymentRecord,
  PaymentSplitItem,
  SessionEvolution,
  Therapist,
  TherapyType,
} from '../../../models/clinic.models';
import {
  ClinicRepository,
  CompletePatientProfileDto,
  CreateAppointmentDto,
  CreateEvolutionDto,
  CreatePatientDto,
  CreatePaymentDto,
  DischargePatientDto,
  DischargePatientResult,
  ReadmitPatientDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
  UpdatePatientBasicInfoDto,
} from '../clinic.repository';
import { SupabaseClientService } from './supabase-client.service';

const PATIENTS_SELECT =
  'id, profile_status, care_status, active_episode_id, discharged_at, discharge_reason, discharge_notes, full_name, is_minor_without_id, document_type, document_number, representative_name, representative_document_type, representative_document_number, phone, home_phone, email, birth_date, dominant_hand, occupation, address, referred_by';
const EPISODES_SELECT =
  'id, patient_id, episode_number, reason, medical_history_number, status, opened_at, closed_at, discharge_reason, discharge_notes, discharged_by, forfeited_sessions';
const PACKAGES_SELECT =
  'id, patient_id, name, total_sessions, remaining_sessions, price_usd, purchased_at';
const ASSESSMENTS_SELECT =
  'patient_id, weight_kg, height_cm, origin, medical_diagnosis, main_symptom, affected_zones, updated_at';
const APPOINTMENTS_SELECT =
  'id, patient_id, therapist_id, episode_id, appointment_date, appointment_time, duration_minutes, appointment_type, therapy_type, status, notes, package_deducted';
const EVOLUTIONS_SELECT =
  'id, appointment_id, patient_id, therapist_id, episode_id, evolution_date, pain_scale, mobility_level, mobility_notes, clinical_notes, applied_therapies, home_routine';
const PAYMENTS_SELECT =
  'id, payment_date, payment_time, patient_id, therapist_id, budget_id, concept, concept_type, sessions_count, line_items, payment_splits, appointment_id, method_name, currency, amount_usd, amount_bs, exchange_rate, reference, status, voided_at, voided_by, void_reason';

@Injectable({
  providedIn: 'root',
})
export class SupabaseClinicRepository implements ClinicRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadSnapshot(): Promise<ClinicPersistedState> {
    const [
      profilesRes,
      patientsRes,
      packagesRes,
      assessmentsRes,
      appointmentsRes,
      evolutionsRes,
      paymentsRes,
      ratesRes,
      episodesRes,
    ] = await Promise.all([
      this.supabase
        .from('profiles')
        .select('id, full_name, specialty, avatar_initials')
        .eq('role', 'fisioterapeuta')
        .eq('is_active', true),
      this.supabase.from('patients').select(PATIENTS_SELECT).order('full_name'),
      this.supabase.from('patient_packages').select(PACKAGES_SELECT).eq('is_active', true),
      this.supabase.from('clinical_assessments').select(ASSESSMENTS_SELECT),
      this.supabase.from('appointments').select(APPOINTMENTS_SELECT).order('appointment_date'),
      this.supabase.from('session_evolutions').select(EVOLUTIONS_SELECT).order('created_at'),
      this.supabase
        .from('payments')
        .select(PAYMENTS_SELECT)
        .order('created_at', { ascending: false }),
      this.supabase
        .from('exchange_rates')
        .select('id, currency, rate, source, recorded_at')
        .eq('currency', 'USD_BCV')
        .order('recorded_at', { ascending: false })
        .limit(1),
      this.supabase
        .from('patient_episodes')
        .select(EPISODES_SELECT)
        .order('episode_number', { ascending: false }),
    ]);

    const therapists: Therapist[] = (profilesRes.data ?? []).map((row) => ({
      id: row.id as string,
      fullName: row.full_name as string,
      specialty: (row.specialty as string) ?? 'Fisioterapia',
      avatarInitials: (row.avatar_initials as string) ?? 'FC',
    }));

    const packageByPatient = new Map<string, PatientPackage>();
    for (const pkg of packagesRes.data ?? []) {
      packageByPatient.set(pkg.patient_id as string, {
        id: pkg.id as string,
        name: pkg.name as string,
        totalSessions: Number(pkg.total_sessions),
        remainingSessions: Number(pkg.remaining_sessions),
        priceUsd: Number(pkg.price_usd),
        purchasedAt: pkg.purchased_at as string,
      });
    }

    const assessmentByPatient = new Map<string, ClinicalAssessment>();
    for (const a of assessmentsRes.data ?? []) {
      assessmentByPatient.set(a.patient_id as string, {
        weightKg: Number(a.weight_kg),
        heightCm: Number(a.height_cm),
        origin: a.origin as AdmissionOrigin,
        medicalDiagnosis: a.medical_diagnosis as string,
        mainSymptom: a.main_symptom as string,
        affectedZones: (a.affected_zones as AffectedZone[]) ?? [],
        updatedAt: a.updated_at as string,
      });
    }

    const patients: Patient[] = (patientsRes.data ?? []).map((p) =>
      this.mapPatientRow(
        p,
        packageByPatient.get(p.id as string) ?? null,
        assessmentByPatient.get(p.id as string),
      ),
    );

    const appointments: Appointment[] = (appointmentsRes.data ?? []).map((apt) =>
      this.mapAppointmentRow(apt),
    );

    const evolutions: SessionEvolution[] = (evolutionsRes.data ?? []).map((ev) => ({
      id: ev.id as string,
      appointmentId: (ev.appointment_id as string | null) ?? undefined,
      patientId: ev.patient_id as string,
      therapistId: ev.therapist_id as string,
      episodeId: (ev.episode_id as string | null) ?? null,
      date: ev.evolution_date as string,
      painScale: Number(ev.pain_scale),
      mobilityLevel: ev.mobility_level as MobilityLevel,
      mobilityNotes: ev.mobility_notes as string,
      clinicalNotes: ev.clinical_notes as string,
      appliedTherapies: (ev.applied_therapies as AppliedSessionTherapy[]) ?? [],
      homeRoutine: (ev.home_routine as AssignedExercise[]) ?? [],
    }));

    const payments: PaymentRecord[] = (paymentsRes.data ?? []).map((pay) => ({
      id: pay.id as string,
      date: pay.payment_date as string,
      time: pay.payment_time as string,
      patientId: pay.patient_id as string,
      therapistId: (pay.therapist_id as string | null) ?? null,
      budgetId: (pay.budget_id as string | null) ?? null,
      concept: pay.concept as string,
      conceptType: pay.concept_type as PaymentConceptType,
      sessionsCount: Number(pay.sessions_count ?? 0),
      lineItems: (pay.line_items as PaymentLineItem[]) ?? [],
      paymentSplits: (pay.payment_splits as PaymentSplitItem[]) ?? [],
      appointmentId: (pay.appointment_id as string | null) ?? undefined,
      methodId: `pm-${String(pay.method_name).toLowerCase().replace(/\s+/g, '-')}`,
      methodName: pay.method_name as string,
      currency: pay.currency as CurrencyCode,
      amountUsd: Number(pay.amount_usd),
      amountBs: Number(pay.amount_bs),
      exchangeRate: Number(pay.exchange_rate),
      reference: (pay.reference as string | null) ?? undefined,
      status: pay.status === 'voided' ? 'voided' : 'active',
      voidedAt: (pay.voided_at as string | null) ?? undefined,
      voidedBy: (pay.voided_by as string | null) ?? undefined,
      voidReason: (pay.void_reason as string | null) ?? undefined,
    }));

    const latestRow = ratesRes.data?.[0];
    const parsedRate = latestRow?.rate ? Number(latestRow.rate) : NaN;
    const bcvRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 52.45;
    const bcvUpdatedAt = (latestRow?.recorded_at as string | undefined) ?? null;
    const bcvSource: ExchangeRateSource =
      latestRow?.source === 'dolarapi' ? 'dolarapi' : 'manual';

    const episodes: PatientEpisode[] = (episodesRes?.data ?? []).map((ep) =>
      this.mapEpisodeRow(ep as Record<string, unknown>),
    );

    return {
      patients,
      therapists,
      appointments,
      evolutions,
      payments,
      episodes,
      bcvRate,
      bcvUpdatedAt,
      bcvSource,
    };
  }

  private mapEpisodeRow(row: Record<string, unknown>): PatientEpisode {
    return {
      id: row['id'] as string,
      patientId: row['patient_id'] as string,
      episodeNumber: Number(row['episode_number'] ?? 1),
      reason: (row['reason'] as string | null)?.trim() || 'Tratamiento inicial',
      medicalHistoryNumber: (row['medical_history_number'] as string | null) ?? null,
      status: row['status'] === 'discharged' ? 'discharged' : 'active',
      openedAt: String(row['opened_at'] ?? '').slice(0, 10),
      closedAt: row['closed_at'] ? String(row['closed_at']).slice(0, 10) : null,
      dischargeReason: (row['discharge_reason'] as DischargeReason | null) ?? null,
      dischargeNotes: (row['discharge_notes'] as string | null) ?? null,
      dischargedBy: (row['discharged_by'] as string | null) ?? null,
      forfeitedSessions: Number(row['forfeited_sessions'] ?? 0),
    };
  }

  private mapPatientRow(
    row: Record<string, unknown>,
    activePackage: PatientPackage | null = null,
    assessment?: ClinicalAssessment,
  ): Patient {
    const isMinor = Boolean(row['is_minor_without_id']);
    const docType = (row['document_type'] as DocumentType | null) ?? null;
    const docNum = (row['document_number'] as string | null) ?? null;
    const repDocType = (row['representative_document_type'] as DocumentType | null) ?? null;
    const repDocNum = (row['representative_document_number'] as string | null) ?? null;

    const cedula = isMinor
      ? `Menor (Rep. ${repDocType ?? 'V'}-${repDocNum ?? ''})`
      : `${docType ?? 'V'}-${docNum ?? ''}`;

    return {
      id: row['id'] as string,
      profileStatus: (row['profile_status'] as PatientProfileStatus | undefined) ?? 'quick',
      careStatus: (row['care_status'] === 'discharged' ? 'discharged' : 'active') as PatientCareStatus,
      activeEpisodeId: (row['active_episode_id'] as string | null) ?? null,
      dischargedAt: (row['discharged_at'] as string | null) ?? null,
      dischargeReason: (row['discharge_reason'] as DischargeReason | null) ?? null,
      dischargeNotes: (row['discharge_notes'] as string | null) ?? null,
      fullName: row['full_name'] as string,
      isMinorWithoutId: isMinor,
      documentType: docType,
      documentNumber: docNum,
      representativeName: (row['representative_name'] as string | null) ?? null,
      representativeDocumentType: repDocType,
      representativeDocumentNumber: repDocNum,
      cedula,
      phone: row['phone'] as string,
      homePhone: (row['home_phone'] as string | null) ?? undefined,
      email: (row['email'] as string | null) ?? undefined,
      birthDate: (row['birth_date'] as string | null) ?? undefined,
      dominantHand: (row['dominant_hand'] as PatientDominantHand | null) ?? undefined,
      occupation: (row['occupation'] as string | null) ?? undefined,
      address: (row['address'] as string | null) ?? undefined,
      referredBy: (row['referred_by'] as string | null) ?? undefined,
      activePackage,
      clinicalAssessment: assessment ?? {
        weightKg: 70,
        heightCm: 170,
        origin: 'Particular',
        medicalDiagnosis: 'Pendiente por valoración inicial',
        mainSymptom: 'Por definir en consulta',
        affectedZones: [],
        updatedAt: new Date().toISOString().slice(0, 10),
      },
    };
  }

  async createPatient(dto: CreatePatientDto): Promise<Patient> {
    const cleanDocNum = dto.documentNumber?.replace(/\D/g, '') || null;
    const cleanRepDocNum = dto.representativeDocumentNumber?.replace(/\D/g, '') || null;

    const { data, error } = await this.supabase
      .from('patients')
      .insert({
        profile_status: 'quick',
        full_name: dto.fullName.trim(),
        is_minor_without_id: dto.isMinorWithoutId,
        document_type: dto.isMinorWithoutId ? null : (dto.documentType ?? 'V'),
        document_number: dto.isMinorWithoutId ? null : cleanDocNum,
        representative_name: dto.isMinorWithoutId ? dto.representativeName?.trim() || null : null,
        representative_document_type: dto.isMinorWithoutId
          ? (dto.representativeDocumentType ?? 'V')
          : null,
        representative_document_number: dto.isMinorWithoutId ? cleanRepDocNum : null,
        phone: dto.phone.trim(),
        email: dto.email?.trim() || null,
      })
      .select()
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error('Ya existe un paciente registrado con esa cédula.');
      }
      throw new Error(error?.message ?? 'No se pudo registrar el paciente.');
    }

    return this.mapPatientRow(data);
  }

  async completePatientProfile(
    patientId: string,
    dto: CompletePatientProfileDto,
  ): Promise<Patient> {
    const patch: Record<string, unknown> = {
      profile_status: 'complete',
      birth_date: dto.birthDate,
      dominant_hand: dto.dominantHand,
      occupation: dto.occupation.trim(),
      address: dto.address.trim(),
      home_phone: dto.homePhone?.trim() || null,
      email: dto.email?.trim() || null,
      referred_by: dto.referredBy?.trim() || null,
    };

    if (dto.fullName?.trim()) patch['full_name'] = dto.fullName.trim();
    if (dto.phone?.trim()) patch['phone'] = dto.phone.trim();

    const { data, error } = await this.supabase
      .from('patients')
      .update(patch)
      .eq('id', patientId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo completar la ficha del paciente.');
    }

    return this.mapPatientRow(data);
  }

  async updatePatientBasicInfo(
    patientId: string,
    dto: UpdatePatientBasicInfoDto,
  ): Promise<Patient> {
    const patch: Record<string, unknown> = {
      full_name: dto.fullName.trim(),
      phone: dto.phone.trim(),
      email: dto.email?.trim() || null,
    };

    if (dto.address !== undefined) {
      patch['address'] = dto.address?.trim() || null;
    }

    if (dto.representativeName !== undefined) {
      patch['representative_name'] = dto.representativeName?.trim() || null;
    }

    if (dto.representativeDocumentType !== undefined) {
      patch['representative_document_type'] = dto.representativeDocumentType || null;
    }

    if (dto.representativeDocumentNumber !== undefined) {
      patch['representative_document_number'] =
        dto.representativeDocumentNumber?.trim() || null;
    }

    const { data, error } = await this.supabase
      .from('patients')
      .update(patch)
      .eq('id', patientId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudieron actualizar los datos del paciente.');
    }

    return this.mapPatientRow(data);
  }

  async updateAssessment(
    patientId: string,
    assessment: ClinicalAssessment,
  ): Promise<void> {
    const { error } = await this.supabase.from('clinical_assessments').upsert(
      {
        patient_id: patientId,
        weight_kg: assessment.weightKg,
        height_cm: assessment.heightCm,
        origin: assessment.origin,
        medical_diagnosis: assessment.medicalDiagnosis,
        main_symptom: assessment.mainSymptom,
        affected_zones: assessment.affectedZones,
        updated_at: assessment.updatedAt,
      },
      { onConflict: 'patient_id' },
    );

    if (error) throw new Error(error.message);
  }

  async dischargePatient(dto: DischargePatientDto): Promise<DischargePatientResult> {
    const { data, error } = await this.supabase.rpc('discharge_patient_atomic', {
      p_patient_id: dto.patientId,
      p_discharge_reason: dto.dischargeReason,
      p_discharge_notes: dto.dischargeNotes?.trim() || null,
      p_cancel_future_appointments: dto.cancelFutureAppointments,
      p_forfeit_remaining_sessions: Boolean(dto.forfeitRemainingSessions),
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo dar de alta al paciente.');
    }

    const payload = data as {
      episode: Record<string, unknown>;
      discharged_at: string;
      cancelled_appointment_ids?: string[];
      forfeited_sessions?: number;
    };

    return {
      episode: this.mapEpisodeRow(payload.episode),
      dischargedAt: payload.discharged_at,
      cancelledAppointmentIds: Array.isArray(payload.cancelled_appointment_ids)
        ? payload.cancelled_appointment_ids
        : [],
      forfeitedSessions: Number(payload.forfeited_sessions ?? 0),
    };
  }

  async revertPatientDischarge(
    patientId: string,
    episodeId?: string,
  ): Promise<PatientEpisode> {
    const { data, error } = await this.supabase.rpc('revert_patient_discharge_atomic', {
      p_patient_id: patientId,
      p_episode_id: episodeId ?? null,
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo revertir el alta del paciente.');
    }

    return this.mapEpisodeRow(data as Record<string, unknown>);
  }

  async updateEpisodeDischargeInfo(
    episodeId: string,
    dischargeReason: DischargeReason,
    dischargeNotes?: string,
  ): Promise<PatientEpisode> {
    const { data, error } = await this.supabase.rpc('update_episode_discharge_info', {
      p_episode_id: episodeId,
      p_discharge_reason: dischargeReason,
      p_discharge_notes: dischargeNotes?.trim() || null,
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar el cierre del episodio.');
    }

    return this.mapEpisodeRow(data as Record<string, unknown>);
  }

  async readmitPatient(dto: ReadmitPatientDto): Promise<PatientEpisode> {
    const { data, error } = await this.supabase.rpc('readmit_patient_atomic', {
      p_patient_id: dto.patientId,
      p_reason: dto.reason.trim() || 'Nuevo ingreso',
      p_medical_history_number: dto.medicalHistoryNumber?.trim() || null,
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo registrar el nuevo ingreso del paciente.');
    }

    return this.mapEpisodeRow(data as Record<string, unknown>);
  }

  async updateEpisodeReason(
    episodeId: string,
    reason: string,
    medicalHistoryNumber?: string | null,
  ): Promise<void> {
    const patch: Record<string, unknown> = { reason: reason.trim() };
    if (medicalHistoryNumber !== undefined) {
      patch['medical_history_number'] = medicalHistoryNumber?.trim() || null;
    }
    const { error } = await this.supabase
      .from('patient_episodes')
      .update(patch)
      .eq('id', episodeId);

    if (error) throw new Error(error.message);
  }

  private mapAppointmentRow(row: Record<string, unknown>): Appointment {
    return {
      id: row['id'] as string,
      patientId: row['patient_id'] as string,
      therapistId: row['therapist_id'] as string,
      episodeId: (row['episode_id'] as string | null) ?? null,
      date: row['appointment_date'] as string,
      time: row['appointment_time'] as string,
      durationMinutes: Number(row['duration_minutes'] ?? 60),
      type: row['appointment_type'] as AppointmentType,
      therapyType: row['therapy_type'] as TherapyType,
      status: row['status'] as AppointmentStatus,
      notes: (row['notes'] as string | null) ?? undefined,
      packageDeducted: Boolean(row['package_deducted']),
    };
  }

  async getAppointmentsByRange(startDate: string, endDate: string): Promise<Appointment[]> {
    const { data, error } = await this.supabase
      .from('appointments')
      .select(APPOINTMENTS_SELECT)
      .gte('appointment_date', startDate)
      .lte('appointment_date', endDate)
      .order('appointment_date')
      .order('appointment_time');

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => this.mapAppointmentRow(row));
  }

  async createAppointment(dto: CreateAppointmentDto): Promise<Appointment> {
    const { data, error } = await this.supabase
      .from('appointments')
      .insert({
        patient_id: dto.patientId,
        therapist_id: dto.therapistId,
        episode_id: dto.episodeId ?? null,
        appointment_date: dto.date,
        appointment_time: dto.time,
        duration_minutes: dto.durationMinutes ?? 60,
        appointment_type: dto.type,
        therapy_type: dto.therapyType,
        status: 'Pendiente',
        notes: dto.notes?.trim() || null,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo crear la cita');
    }

    return this.mapAppointmentRow(data);
  }

  async updateAppointment(
    appointmentId: string,
    dto: UpdateAppointmentDto,
  ): Promise<Appointment> {
    const patch: Record<string, unknown> = {
      patient_id: dto.patientId,
      therapist_id: dto.therapistId,
      appointment_date: dto.date,
      appointment_time: dto.time,
      duration_minutes: dto.durationMinutes ?? 60,
      appointment_type: dto.type,
      therapy_type: dto.therapyType,
      notes: dto.notes?.trim() || null,
    };
    if (dto.episodeId !== undefined) {
      patch['episode_id'] = dto.episodeId;
    }

    const { data, error } = await this.supabase
      .from('appointments')
      .update(patch)
      .eq('id', appointmentId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar la cita');
    }

    return this.mapAppointmentRow(data);
  }

  async rescheduleAppointment(
    appointmentId: string,
    dto: RescheduleAppointmentDto,
  ): Promise<Appointment> {
    const patch: Record<string, unknown> = {
      appointment_date: dto.date,
      appointment_time: dto.time,
    };
    if (dto.durationMinutes !== undefined) {
      patch['duration_minutes'] = dto.durationMinutes;
    }

    const { data, error } = await this.supabase
      .from('appointments')
      .update(patch)
      .eq('id', appointmentId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo reprogramar la cita');
    }

    return this.mapAppointmentRow(data);
  }

  async updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
  ): Promise<{ packageDeducted: boolean }> {
    const { data, error } = await this.supabase.rpc(
      'update_appointment_status_atomic',
      {
        p_appointment_id: appointmentId,
        p_new_status: status,
      },
    );

    if (error) throw new Error(error.message);
    const result = data as { package_deducted?: boolean } | null;
    return { packageDeducted: Boolean(result?.package_deducted) };
  }

  async saveEvolution(dto: CreateEvolutionDto): Promise<SessionEvolution> {
    const insertPayload: Record<string, unknown> = {
      appointment_id: dto.appointmentId ?? null,
      patient_id: dto.patientId,
      therapist_id: dto.therapistId,
      pain_scale: dto.painScale,
      mobility_level: dto.mobilityLevel,
      mobility_notes: dto.mobilityNotes,
      clinical_notes: dto.clinicalNotes,
      home_routine: dto.homeRoutine,
    };
    if (dto.episodeId !== undefined) {
      insertPayload['episode_id'] = dto.episodeId;
    }

    const { data, error } = await this.supabase
      .from('session_evolutions')
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo guardar la evolución');
    }

    if (dto.completeAppointment && dto.appointmentId) {
      await this.updateAppointmentStatus(dto.appointmentId, 'Completada');
    }

    return {
      id: data.id as string,
      appointmentId: (data.appointment_id as string | null) ?? undefined,
      patientId: data.patient_id as string,
      therapistId: data.therapist_id as string,
      episodeId: (data.episode_id as string | null) ?? null,
      date: data.evolution_date as string,
      painScale: Number(data.pain_scale),
      mobilityLevel: data.mobility_level as MobilityLevel,
      mobilityNotes: data.mobility_notes as string,
      clinicalNotes: data.clinical_notes as string,
      appliedTherapies: (data.applied_therapies as AppliedSessionTherapy[]) ?? [],
      homeRoutine: (data.home_routine as AssignedExercise[]) ?? [],
    };
  }

  async recordPayment(dto: CreatePaymentDto): Promise<PaymentRecord> {
    const { data, error } = await this.supabase.rpc('record_payment_atomic', {
      p_patient_id: dto.patientId,
      p_therapist_id: dto.therapistId ?? null,
      p_budget_id: dto.budgetId ?? null,
      p_appointment_id: dto.appointmentId ?? null,
      p_concept: dto.concept,
      p_concept_type: dto.conceptType,
      p_sessions_count: dto.sessionsCount ?? 0,
      p_line_items: dto.lineItems ?? [],
      p_payment_splits: dto.paymentSplits ?? [],
      p_method_name: dto.methodName,
      p_currency: dto.currency,
      p_amount_usd: dto.amountUsd,
      p_amount_bs: dto.amountBs,
      p_exchange_rate: dto.exchangeRate,
      p_reference: dto.reference ?? null,
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo registrar el cobro');
    }

    const now = new Date();
    return {
      id: data as string,
      date: now.toISOString().slice(0, 10),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      patientId: dto.patientId,
      therapistId: dto.therapistId ?? null,
      budgetId: dto.budgetId ?? null,
      concept: dto.concept,
      conceptType: dto.conceptType,
      sessionsCount: dto.sessionsCount ?? 0,
      lineItems: dto.lineItems ?? [],
      paymentSplits: dto.paymentSplits ?? [],
      appointmentId: dto.appointmentId,
      methodId: `pm-${dto.methodName.toLowerCase().replace(/\s+/g, '-')}`,
      methodName: dto.methodName,
      currency: dto.currency,
      amountUsd: dto.amountUsd,
      amountBs: dto.amountBs,
      exchangeRate: dto.exchangeRate,
      reference: dto.reference,
      status: 'active',
    };
  }

  async voidPayment(paymentId: string, reason: string): Promise<PaymentRecord> {
    const { data, error } = await this.supabase.rpc('void_payment_atomic', {
      p_payment_id: paymentId,
      p_reason: reason.trim(),
    });

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo anular el cobro.');
    }

    const pay = data as Record<string, unknown>;
    return {
      id: String(pay['id']),
      date: String(pay['payment_date']),
      time: String(pay['payment_time']),
      patientId: String(pay['patient_id']),
      therapistId: (pay['therapist_id'] as string | null) ?? null,
      budgetId: (pay['budget_id'] as string | null) ?? null,
      concept: String(pay['concept']),
      conceptType: pay['concept_type'] as PaymentConceptType,
      sessionsCount: Number(pay['sessions_count'] ?? 0),
      lineItems: (pay['line_items'] as PaymentLineItem[]) ?? [],
      paymentSplits: (pay['payment_splits'] as PaymentSplitItem[]) ?? [],
      appointmentId: (pay['appointment_id'] as string | null) ?? undefined,
      methodId: `pm-${String(pay['method_name']).toLowerCase().replace(/\s+/g, '-')}`,
      methodName: String(pay['method_name']),
      currency: pay['currency'] as CurrencyCode,
      amountUsd: Number(pay['amount_usd']),
      amountBs: Number(pay['amount_bs']),
      exchangeRate: Number(pay['exchange_rate']),
      reference: (pay['reference'] as string | null) ?? undefined,
      status: 'voided',
      voidedAt: (pay['voided_at'] as string | null) ?? new Date().toISOString(),
      voidedBy: (pay['voided_by'] as string | null) ?? undefined,
      voidReason: (pay['void_reason'] as string | null) ?? reason.trim(),
    };
  }

  async getLatestExchangeRate(currency = 'USD_BCV'): Promise<ExchangeRateRecord | null> {
    const { data, error } = await this.supabase
      .from('exchange_rates')
      .select('id, currency, rate, source, recorded_at')
      .eq('currency', currency)
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    const rate = Number(data.rate);
    if (!Number.isFinite(rate) || rate <= 0) return null;

    return {
      id: data.id as string,
      currency: data.currency as string,
      rate,
      source: data.source === 'dolarapi' ? 'dolarapi' : 'manual',
      recordedAt: data.recorded_at as string,
    };
  }

  async insertManualExchangeRate(
    rate: number,
    currency = 'USD_BCV',
  ): Promise<ExchangeRateRecord> {
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new Error('La tasa de cambio debe ser un número mayor a 0.');
    }

    const normalized = Number(rate.toFixed(4));
    const { data, error } = await this.supabase
      .from('exchange_rates')
      .insert({
        currency,
        rate: normalized,
        source: 'manual',
      })
      .select('id, currency, rate, source, recorded_at')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo guardar la tasa manual.');
    }

    return {
      id: data.id as string,
      currency: data.currency as string,
      rate: Number(data.rate),
      source: data.source === 'dolarapi' ? 'dolarapi' : 'manual',
      recordedAt: data.recorded_at as string,
    };
  }

  async updateBcvRate(rate: number): Promise<void> {
    await this.insertManualExchangeRate(rate, 'USD_BCV');
  }
}
