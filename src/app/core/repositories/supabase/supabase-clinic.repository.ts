import { Injectable, inject } from '@angular/core';
import {
  AdmissionOrigin,
  AffectedZone,
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AssignedExercise,
  ClinicalAssessment,
  ClinicPersistedState,
  CurrencyCode,
  ExchangeRateRecord,
  ExchangeRateSource,
  MobilityLevel,
  Patient,
  PatientPackage,
  PaymentMethodName,
  PaymentRecord,
  SessionEvolution,
  Therapist,
  TherapyType,
} from '../../../models/clinic.models';
import {
  ClinicRepository,
  CreateAppointmentDto,
  CreateEvolutionDto,
  CreatePatientDto,
  CreatePaymentDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from '../clinic.repository';
import { SupabaseClientService } from './supabase-client.service';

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
    ] = await Promise.all([
      this.supabase
        .from('profiles')
        .select('id, full_name, specialty, avatar_initials')
        .eq('role', 'fisioterapeuta')
        .eq('is_active', true),
      this.supabase.from('patients').select('*').order('full_name'),
      this.supabase.from('patient_packages').select('*').eq('is_active', true),
      this.supabase.from('clinical_assessments').select('*'),
      this.supabase.from('appointments').select('*').order('appointment_date'),
      this.supabase.from('session_evolutions').select('*').order('created_at'),
      this.supabase.from('payments').select('*').order('created_at', { ascending: false }),
      this.supabase
        .from('exchange_rates')
        .select('id, currency, rate, source, recorded_at')
        .eq('currency', 'USD_BCV')
        .order('recorded_at', { ascending: false })
        .limit(1),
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

    const patients: Patient[] = (patientsRes.data ?? []).map((p) => ({
      id: p.id as string,
      fullName: p.full_name as string,
      cedula: p.cedula as string,
      phone: p.phone as string,
      email: (p.email as string | null) ?? undefined,
      emergencyContactName: p.emergency_contact_name as string,
      emergencyContactPhone: p.emergency_contact_phone as string,
      activePackage: packageByPatient.get(p.id as string) ?? null,
      clinicalAssessment: assessmentByPatient.get(p.id as string) ?? {
        weightKg: 70,
        heightCm: 170,
        origin: 'Particular',
        medicalDiagnosis: 'Pendiente por valoración',
        mainSymptom: '',
        affectedZones: [],
        updatedAt: new Date().toISOString().slice(0, 10),
      },
    }));

    const appointments: Appointment[] = (appointmentsRes.data ?? []).map((apt) =>
      this.mapAppointmentRow(apt),
    );

    const evolutions: SessionEvolution[] = (evolutionsRes.data ?? []).map((ev) => ({
      id: ev.id as string,
      appointmentId: (ev.appointment_id as string | null) ?? undefined,
      patientId: ev.patient_id as string,
      therapistId: ev.therapist_id as string,
      date: ev.evolution_date as string,
      painScale: Number(ev.pain_scale),
      mobilityLevel: ev.mobility_level as MobilityLevel,
      mobilityNotes: ev.mobility_notes as string,
      clinicalNotes: ev.clinical_notes as string,
      homeRoutine: (ev.home_routine as AssignedExercise[]) ?? [],
    }));

    const payments: PaymentRecord[] = (paymentsRes.data ?? []).map((pay) => ({
      id: pay.id as string,
      date: pay.payment_date as string,
      time: pay.payment_time as string,
      patientId: pay.patient_id as string,
      concept: pay.concept as string,
      conceptType: pay.concept_type as 'Cita individual' | 'Paquete 10 sesiones',
      appointmentId: (pay.appointment_id as string | null) ?? undefined,
      methodId: `pm-${String(pay.method_name).toLowerCase().replace(/\s+/g, '-')}`,
      methodName: pay.method_name as PaymentMethodName,
      currency: pay.currency as CurrencyCode,
      amountUsd: Number(pay.amount_usd),
      amountBs: Number(pay.amount_bs),
      exchangeRate: Number(pay.exchange_rate),
      reference: (pay.reference as string | null) ?? undefined,
    }));

    const latestRow = ratesRes.data?.[0];
    const parsedRate = latestRow?.rate ? Number(latestRow.rate) : NaN;
    const bcvRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 52.45;
    const bcvUpdatedAt = (latestRow?.recorded_at as string | undefined) ?? null;
    const bcvSource: ExchangeRateSource =
      latestRow?.source === 'dolarapi' ? 'dolarapi' : 'manual';

    return {
      patients,
      therapists,
      appointments,
      evolutions,
      payments,
      bcvRate,
      bcvUpdatedAt,
      bcvSource,
    };
  }

  async createPatient(dto: CreatePatientDto): Promise<Patient> {
    const { data, error } = await this.supabase
      .from('patients')
      .insert({
        full_name: dto.fullName.trim(),
        cedula: dto.cedula.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.trim() || null,
        emergency_contact_name: dto.emergencyContactName?.trim() || 'Por registrar',
        emergency_contact_phone: dto.emergencyContactPhone?.trim() || dto.phone.trim(),
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo registrar el paciente');
    }

    return {
      id: data.id as string,
      fullName: data.full_name as string,
      cedula: data.cedula as string,
      phone: data.phone as string,
      email: (data.email as string | null) ?? undefined,
      emergencyContactName: data.emergency_contact_name as string,
      emergencyContactPhone: data.emergency_contact_phone as string,
      activePackage: null,
      clinicalAssessment: {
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

  private mapAppointmentRow(row: Record<string, unknown>): Appointment {
    return {
      id: row['id'] as string,
      patientId: row['patient_id'] as string,
      therapistId: row['therapist_id'] as string,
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
      .select('*')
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
    const { data, error } = await this.supabase
      .from('appointments')
      .update({
        patient_id: dto.patientId,
        therapist_id: dto.therapistId,
        appointment_date: dto.date,
        appointment_time: dto.time,
        duration_minutes: dto.durationMinutes ?? 60,
        appointment_type: dto.type,
        therapy_type: dto.therapyType,
        notes: dto.notes?.trim() || null,
      })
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
    const { data, error } = await this.supabase
      .from('session_evolutions')
      .insert({
        appointment_id: dto.appointmentId ?? null,
        patient_id: dto.patientId,
        therapist_id: dto.therapistId,
        pain_scale: dto.painScale,
        mobility_level: dto.mobilityLevel,
        mobility_notes: dto.mobilityNotes,
        clinical_notes: dto.clinicalNotes,
        home_routine: dto.homeRoutine,
      })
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
      date: data.evolution_date as string,
      painScale: Number(data.pain_scale),
      mobilityLevel: data.mobility_level as MobilityLevel,
      mobilityNotes: data.mobility_notes as string,
      clinicalNotes: data.clinical_notes as string,
      homeRoutine: (data.home_routine as AssignedExercise[]) ?? [],
    };
  }

  async recordPayment(dto: CreatePaymentDto): Promise<PaymentRecord> {
    const { data, error } = await this.supabase.rpc(
      'record_payment_and_package_atomic',
      {
        p_patient_id: dto.patientId,
        p_concept: dto.concept,
        p_concept_type: dto.conceptType,
        p_appointment_id: dto.appointmentId ?? null,
        p_method_name: dto.methodName,
        p_currency: dto.currency,
        p_amount_usd: dto.amountUsd,
        p_amount_bs: dto.amountBs,
        p_exchange_rate: dto.exchangeRate,
        p_reference: dto.reference ?? null,
      },
    );

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo registrar el cobro');
    }

    const now = new Date();
    return {
      id: data as string,
      date: now.toISOString().slice(0, 10),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      patientId: dto.patientId,
      concept: dto.concept,
      conceptType: dto.conceptType,
      appointmentId: dto.appointmentId,
      methodId: `pm-${dto.methodName.toLowerCase().replace(/\s+/g, '-')}`,
      methodName: dto.methodName,
      currency: dto.currency,
      amountUsd: dto.amountUsd,
      amountBs: dto.amountBs,
      exchangeRate: dto.exchangeRate,
      reference: dto.reference,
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
