import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { CLINIC_REPOSITORY } from '../core/repositories/clinic.repository';
import {
  ANATOMICAL_ZONES,
  EXERCISE_CATALOG,
  PAYMENT_METHODS,
  createInitialClinicState,
  formatIsoDate,
} from '../data/mock-clinic.data';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AssignedExercise,
  ClinicalAssessment,
  ClinicPersistedState,
  CurrencyCode,
  DocumentType,
  ExchangeRateSource,
  MobilityLevel,
  Patient,
  PaymentMethodName,
  PaymentRecord,
  SessionEvolution,
  TherapyType,
} from '../models/clinic.models';

const STORAGE_KEY = 'fisio_clinic_demo_v1';

@Injectable({
  providedIn: 'root',
})
export class ClinicStateService {
  private readonly clinicRepo = inject(CLINIC_REPOSITORY, { optional: true });
  private readonly auth = inject(AuthService);

  private readonly state = signal<ClinicPersistedState>(this.loadInitialState());

  readonly patients = computed(() => this.state().patients);
  readonly therapists = computed(() => this.state().therapists);
  readonly appointments = computed(() => this.state().appointments);
  readonly evolutions = computed(() => this.state().evolutions);
  readonly payments = computed(() => this.state().payments);
  readonly bcvRate = computed(() => this.state().bcvRate);
  readonly bcvUpdatedAt = computed<string | null>(() => this.state().bcvUpdatedAt ?? null);
  readonly bcvSource = computed<ExchangeRateSource>(() => this.state().bcvSource ?? 'manual');

  readonly anatomicalZones = ANATOMICAL_ZONES;
  readonly exerciseCatalog = EXERCISE_CATALOG;
  readonly paymentMethods = PAYMENT_METHODS;

  readonly activeSessionAppointmentId = signal<string | null>(null);
  readonly selectedPatientId = signal<string>('pat-1');

  readonly todayIso = formatIsoDate(new Date());

  readonly todayPayments = computed(() =>
    this.payments().filter((p) => p.date === this.todayIso),
  );

  readonly todayUsdTotal = computed(() =>
    this.todayPayments().reduce((acc, p) => {
      if (p.paymentSplits && p.paymentSplits.length > 0) {
        return (
          acc +
          p.paymentSplits
            .filter((sp) => sp.currency === 'USD')
            .reduce((s, sp) => s + sp.amountUsd, 0)
        );
      }
      return p.currency === 'USD' ? acc + p.amountUsd : acc;
    }, 0),
  );

  readonly todayBsTotal = computed(() =>
    this.todayPayments().reduce((acc, p) => {
      if (p.paymentSplits && p.paymentSplits.length > 0) {
        return (
          acc +
          p.paymentSplits
            .filter((sp) => sp.currency === 'Bs')
            .reduce((s, sp) => s + sp.amountBs, 0)
        );
      }
      return p.currency === 'Bs' ? acc + p.amountBs : acc;
    }, 0),
  );

  readonly paidByBudgetId = computed(() => {
    const map = new Map<string, number>();
    for (const pay of this.payments()) {
      if (pay.budgetId) {
        map.set(pay.budgetId, (map.get(pay.budgetId) ?? 0) + pay.amountUsd);
      }
    }
    return map;
  });

  constructor() {
    effect(() => {
      const snapshot = this.state();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de cuota/privacidad en entornos restringidos
      }
    });

    effect(() => {
      if (environment.useSupabase && this.auth.isAuthenticated()) {
        if (this.auth.user()) {
          void this.refreshFromRepository();
        } else {
          void this.refreshLatestBcvRate();
        }
      }
    });
  }

  /** Carga el snapshot completo desde Supabase (pacientes, fisioterapeutas, citas, evoluciones, pagos y tasa BCV). */
  async refreshFromRepository(): Promise<void> {
    if (!environment.useSupabase || !this.clinicRepo) return;
    try {
      const snapshot = await this.clinicRepo.loadSnapshot();
      this.state.set(snapshot);
    } catch {
      void this.refreshLatestBcvRate();
    }
  }

  /** Consulta el último registro válido de USD_BCV (con fallback automático en fines de semana/feriados). */
  async refreshLatestBcvRate(): Promise<void> {
    if (!environment.useSupabase || !this.clinicRepo) return;
    try {
      const latest = await this.clinicRepo.getLatestExchangeRate('USD_BCV');
      if (latest && Number.isFinite(latest.rate) && latest.rate > 0) {
        this.state.update((s) => ({
          ...s,
          bcvRate: latest.rate,
          bcvUpdatedAt: latest.recordedAt,
          bcvSource: latest.source,
        }));
      }
    } catch {
      // Mantiene el valor actual en caché/fallback si no hay conexión o sesión Supabase
    }
  }

  private loadInitialState(): ClinicPersistedState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ClinicPersistedState;
        if (parsed && Array.isArray(parsed.patients) && Array.isArray(parsed.appointments)) {
          return parsed;
        }
      }
    } catch {
      // Fallback a datos iniciales
    }
    return createInitialClinicState();
  }

  getPatientById(id: string): Patient | undefined {
    return this.patients().find((p) => p.id === id);
  }

  getTherapistById(id: string) {
    return this.therapists().find((t) => t.id === id);
  }

  setBcvRate(rate: number): void {
    void this.updateManualBcvRate(rate);
  }

  /** Actualiza la tasa BCV manualmente, registra el respaldo en exchange_rates y refresca los Signals al instante. */
  async updateManualBcvRate(newRate: number): Promise<boolean> {
    if (!Number.isFinite(newRate) || newRate <= 0) return false;

    const normalized = Number(newRate.toFixed(4));
    const optimisticTimestamp = new Date().toISOString();

    this.state.update((s) => ({
      ...s,
      bcvRate: normalized,
      bcvUpdatedAt: optimisticTimestamp,
      bcvSource: 'manual',
    }));

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      try {
        const saved = await this.clinicRepo.insertManualExchangeRate(normalized, 'USD_BCV');
        this.state.update((s) => ({
          ...s,
          bcvRate: saved.rate,
          bcvUpdatedAt: saved.recordedAt,
          bcvSource: saved.source,
        }));
      } catch {
        // Conserva el valor local en modo demo o si la sesión remota no tiene permisos
      }
    }

    return true;
  }

  updateAppointmentStatus(appointmentId: string, newStatus: AppointmentStatus): void {
    this.state.update((s) => {
      const target = s.appointments.find((a) => a.id === appointmentId);
      if (!target) return s;

      const shouldDeduct =
        (newStatus === 'Completada' || newStatus === 'No asistió') &&
        !target.packageDeducted;

      let updatedPatients = s.patients;
      let deducted = Boolean(target.packageDeducted);

      if (shouldDeduct) {
        const patient = s.patients.find((p) => p.id === target.patientId);
        if (patient?.activePackage && patient.activePackage.remainingSessions > 0) {
          deducted = true;
          updatedPatients = s.patients.map((p) =>
            p.id === patient.id && p.activePackage
              ? {
                  ...p,
                  activePackage: {
                    ...p.activePackage,
                    remainingSessions: p.activePackage.remainingSessions - 1,
                  },
                }
              : p,
          );
        }
      }

      const updatedAppointments = s.appointments.map((a) =>
        a.id === appointmentId
          ? { ...a, status: newStatus, packageDeducted: deducted }
          : a,
      );

      return {
        ...s,
        patients: updatedPatients,
        appointments: updatedAppointments,
      };
    });

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      void this.clinicRepo.updateAppointmentStatus(appointmentId, newStatus).catch(() => {
        // Mantiene consistencia si falla la red
      });
    }
  }

  addAppointment(payload: {
    patientId: string;
    therapistId: string;
    date: string;
    time: string;
    durationMinutes?: number;
    type: AppointmentType;
    therapyType: TherapyType;
    notes?: string;
  }): Appointment {
    const tempId = `apt-${Date.now()}`;
    const newAppointment: Appointment = {
      id: tempId,
      patientId: payload.patientId,
      therapistId: payload.therapistId,
      date: payload.date,
      time: payload.time,
      durationMinutes: payload.durationMinutes ?? 60,
      type: payload.type,
      therapyType: payload.therapyType,
      status: 'Pendiente',
      notes: payload.notes?.trim() || undefined,
    };

    this.state.update((s) => ({
      ...s,
      appointments: [...s.appointments, newAppointment],
    }));

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      void this.clinicRepo
        .createAppointment({
          patientId: payload.patientId,
          therapistId: payload.therapistId,
          date: payload.date,
          time: payload.time,
          durationMinutes: payload.durationMinutes ?? 60,
          type: payload.type,
          therapyType: payload.therapyType,
          notes: payload.notes,
        })
        .then((saved) => {
          this.state.update((s) => ({
            ...s,
            appointments: s.appointments.map((a) => (a.id === tempId ? saved : a)),
          }));
        })
        .catch(() => {
          this.state.update((s) => ({
            ...s,
            appointments: s.appointments.filter((a) => a.id !== tempId),
          }));
        });
    }

    return newAppointment;
  }

  hasAppointmentConflict(params: {
    therapistId: string;
    date: string;
    time: string;
    durationMinutes?: number;
    excludeAppointmentId?: string;
  }): boolean {
    // Permite solapamientos parciales en sala (ej. 09:00 y 09:30); solo bloquea la misma hora exacta de inicio.
    return this.appointments().some(
      (a) =>
        a.id !== params.excludeAppointmentId &&
        a.status !== 'Cancelada' &&
        a.therapistId === params.therapistId &&
        a.date === params.date &&
        a.time === params.time,
    );
  }

  rescheduleAppointment(
    appointmentId: string,
    payload: { date: string; time: string; durationMinutes?: number },
  ): { ok: boolean; error?: string } {
    const current = this.appointments().find((a) => a.id === appointmentId);
    if (!current) {
      return { ok: false, error: 'La cita no existe.' };
    }

    const duration = payload.durationMinutes ?? current.durationMinutes ?? 60;
    if (duration < 30 || duration > 240) {
      return { ok: false, error: 'La duración debe estar entre 30 y 240 minutos.' };
    }

    const conflict = this.hasAppointmentConflict({
      therapistId: current.therapistId,
      date: payload.date,
      time: payload.time,
      durationMinutes: duration,
      excludeAppointmentId: appointmentId,
    });

    if (conflict) {
      return {
        ok: false,
        error: 'Choque de horario: el fisioterapeuta ya tiene una cita que inicia a esa misma hora.',
      };
    }

    this.state.update((s) => ({
      ...s,
      appointments: s.appointments.map((a) =>
        a.id === appointmentId
          ? { ...a, date: payload.date, time: payload.time, durationMinutes: duration }
          : a,
      ),
    }));

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      void this.clinicRepo
        .rescheduleAppointment(appointmentId, {
          date: payload.date,
          time: payload.time,
          durationMinutes: duration,
        })
        .catch(() => {
          this.state.update((s) => ({
            ...s,
            appointments: s.appointments.map((a) =>
              a.id === appointmentId ? current : a,
            ),
          }));
        });
    }

    return { ok: true };
  }

  updateAppointment(
    appointmentId: string,
    payload: {
      patientId: string;
      therapistId: string;
      date: string;
      time: string;
      durationMinutes?: number;
      type: AppointmentType;
      therapyType: TherapyType;
      notes?: string;
    },
  ): { ok: boolean; error?: string } {
    const current = this.appointments().find((a) => a.id === appointmentId);
    const duration = payload.durationMinutes ?? 60;
    const conflict = this.hasAppointmentConflict({
      therapistId: payload.therapistId,
      date: payload.date,
      time: payload.time,
      durationMinutes: duration,
      excludeAppointmentId: appointmentId,
    });

    if (conflict) {
      return {
        ok: false,
        error: 'Choque de horario: el fisioterapeuta ya tiene otra cita que inicia a esa misma hora.',
      };
    }

    this.state.update((s) => ({
      ...s,
      appointments: s.appointments.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              patientId: payload.patientId,
              therapistId: payload.therapistId,
              date: payload.date,
              time: payload.time,
              durationMinutes: duration,
              type: payload.type,
              therapyType: payload.therapyType,
              notes: payload.notes?.trim() || undefined,
            }
          : a,
      ),
    }));

    if (environment.useSupabase && this.clinicRepo && this.auth.user() && current) {
      void this.clinicRepo
        .updateAppointment(appointmentId, {
          ...payload,
          durationMinutes: duration,
        })
        .catch(() => {
          this.state.update((s) => ({
            ...s,
            appointments: s.appointments.map((a) =>
              a.id === appointmentId ? current : a,
            ),
          }));
        });
    }

    return { ok: true };
  }

  async quickCreatePatient(payload: {
    fullName: string;
    isMinorWithoutId: boolean;
    documentType?: DocumentType | null;
    documentNumber?: string | null;
    representativeName?: string | null;
    representativeDocumentType?: DocumentType | null;
    representativeDocumentNumber?: string | null;
    phone: string;
  }): Promise<{ patient?: Patient; error?: string }> {
    const cleanDocNum = payload.documentNumber?.replace(/\D/g, '') || null;
    const cleanRepDocNum = payload.representativeDocumentNumber?.replace(/\D/g, '') || null;

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      try {
        const saved = await this.clinicRepo.createPatient({
          fullName: payload.fullName.trim(),
          isMinorWithoutId: payload.isMinorWithoutId,
          documentType: payload.documentType ?? 'V',
          documentNumber: cleanDocNum,
          representativeName: payload.representativeName?.trim() || null,
          representativeDocumentType: payload.representativeDocumentType ?? 'V',
          representativeDocumentNumber: cleanRepDocNum,
          phone: payload.phone.trim(),
        });

        this.state.update((s) => ({
          ...s,
          patients: [saved, ...s.patients],
        }));

        return { patient: saved };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : 'No se pudo registrar el paciente.',
        };
      }
    }

    if (!payload.isMinorWithoutId && cleanDocNum) {
      const docType = payload.documentType ?? 'V';
      const duplicate = this.patients().some(
        (p) =>
          !p.isMinorWithoutId &&
          p.documentType === docType &&
          p.documentNumber === cleanDocNum,
      );
      if (duplicate) {
        return { error: 'Ya existe un paciente registrado con esa cédula.' };
      }
    }

    const cedula = payload.isMinorWithoutId
      ? `Menor (Rep. ${payload.representativeDocumentType ?? 'V'}-${cleanRepDocNum ?? ''})`
      : `${payload.documentType ?? 'V'}-${cleanDocNum ?? ''}`;

    const newPatient: Patient = {
      id: `pat-${Date.now()}`,
      profileStatus: 'quick',
      fullName: payload.fullName.trim(),
      isMinorWithoutId: payload.isMinorWithoutId,
      documentType: payload.isMinorWithoutId ? null : (payload.documentType ?? 'V'),
      documentNumber: payload.isMinorWithoutId ? null : cleanDocNum,
      representativeName: payload.isMinorWithoutId ? payload.representativeName?.trim() || null : null,
      representativeDocumentType: payload.isMinorWithoutId
        ? (payload.representativeDocumentType ?? 'V')
        : null,
      representativeDocumentNumber: payload.isMinorWithoutId ? cleanRepDocNum : null,
      cedula,
      phone: payload.phone.trim(),
      activePackage: null,
      clinicalAssessment: {
        weightKg: 70,
        heightCm: 170,
        origin: 'Particular',
        medicalDiagnosis: 'Pendiente por valoración inicial',
        mainSymptom: 'Por definir en consulta',
        affectedZones: [],
        updatedAt: this.todayIso,
      },
    };

    this.state.update((s) => ({
      ...s,
      patients: [newPatient, ...s.patients],
    }));

    return { patient: newPatient };
  }

  updatePatientAssessment(patientId: string, assessment: ClinicalAssessment): void {
    this.state.update((s) => ({
      ...s,
      patients: s.patients.map((p) =>
        p.id === patientId ? { ...p, clinicalAssessment: assessment } : p,
      ),
    }));
  }

  upsertPatientFromHistory(payload: {
    fullName: string;
    cedula: string;
    phone: string;
    email?: string;
    medicalDiagnosis: string;
    mainSymptom: string;
    affectedZoneLabels: string[];
  }): Patient {
    const normalizedCedula = payload.cedula.trim().toUpperCase();
    const existing = this.patients().find(
      (p) => p.cedula.trim().toUpperCase() === normalizedCedula,
    );

    const mappedZones = payload.affectedZoneLabels.slice(0, 4).map((label) => ({
      zoneId: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      zoneName: label,
      laterality: (label.includes('Der')
        ? 'Derecha'
        : label.includes('Izq')
          ? 'Izquierda'
          : 'Bilateral') as 'Izquierda' | 'Derecha' | 'Bilateral',
    }));

    if (existing) {
      const updated: Patient = {
        ...existing,
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        email: payload.email?.trim() || existing.email,
        clinicalAssessment: {
          ...existing.clinicalAssessment,
          medicalDiagnosis: payload.medicalDiagnosis.trim(),
          mainSymptom: payload.mainSymptom.trim(),
          affectedZones:
            mappedZones.length > 0
              ? mappedZones
              : existing.clinicalAssessment.affectedZones,
          updatedAt: this.todayIso,
        },
      };

      this.state.update((s) => ({
        ...s,
        patients: s.patients.map((p) => (p.id === existing.id ? updated : p)),
      }));
      this.selectedPatientId.set(existing.id);
      return updated;
    }

    const created: Patient = {
      id: `pat-${Date.now()}`,
      fullName: payload.fullName.trim(),
      cedula: payload.cedula.trim(),
      phone: payload.phone.trim(),
      email: payload.email?.trim() || undefined,
      emergencyContactName: 'Por registrar',
      emergencyContactPhone: payload.phone.trim(),
      activePackage: null,
      clinicalAssessment: {
        weightKg: 70,
        heightCm: 170,
        origin: 'Particular',
        medicalDiagnosis: payload.medicalDiagnosis.trim(),
        mainSymptom: payload.mainSymptom.trim(),
        affectedZones: mappedZones,
        updatedAt: this.todayIso,
      },
    };

    this.state.update((s) => ({
      ...s,
      patients: [created, ...s.patients],
    }));
    this.selectedPatientId.set(created.id);
    return created;
  }

  addSessionEvolution(payload: {
    appointmentId?: string;
    patientId: string;
    therapistId: string;
    painScale: number;
    mobilityLevel: MobilityLevel;
    mobilityNotes: string;
    clinicalNotes: string;
    homeRoutine: AssignedExercise[];
    completeAppointment: boolean;
  }): SessionEvolution {
    const evolution: SessionEvolution = {
      id: `ev-${Date.now()}`,
      appointmentId: payload.appointmentId,
      patientId: payload.patientId,
      therapistId: payload.therapistId,
      date: this.todayIso,
      painScale: payload.painScale,
      mobilityLevel: payload.mobilityLevel,
      mobilityNotes: payload.mobilityNotes.trim(),
      clinicalNotes: payload.clinicalNotes.trim(),
      homeRoutine: payload.homeRoutine,
    };

    this.state.update((s) => ({
      ...s,
      evolutions: [...s.evolutions, evolution],
    }));

    if (payload.completeAppointment && payload.appointmentId) {
      this.updateAppointmentStatus(payload.appointmentId, 'Completada');
    }

    return evolution;
  }

  async addPayment(payload: {
    patientId: string;
    therapistId?: string | null;
    budgetId?: string | null;
    concept: string;
    conceptType:
      | 'Cita individual'
      | 'Paquete 10 sesiones'
      | 'Sesión / Adelanto'
      | 'Tratamiento adicional'
      | 'Sesiones + Adicionales'
      | 'Abono a presupuesto'
      | 'Presupuesto completo';
    sessionsCount?: number;
    lineItems?: {
      id: string;
      description: string;
      quantity: number;
      unitPriceUsd: number;
      kind: 'session' | 'extra' | 'budget';
    }[];
    paymentSplits?: {
      id: string;
      methodId: string;
      methodName: PaymentMethodName;
      currency: 'USD' | 'Bs';
      amountUsd: number;
      amountBs: number;
      reference?: string;
    }[];
    appointmentId?: string;
    methodId: string;
    methodName: string;
    currency: CurrencyCode;
    amountUsd: number;
    amountBs: number;
    exchangeRate: number;
    reference?: string;
  }): Promise<PaymentRecord> {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}`;

    const frozenRate =
      Number.isFinite(payload.exchangeRate) && payload.exchangeRate > 0
        ? Number(payload.exchangeRate.toFixed(4))
        : this.bcvRate();
    const frozenUsd = Number(payload.amountUsd.toFixed(2));
    const frozenBs = Number((frozenUsd * frozenRate).toFixed(2));

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      const saved = await this.clinicRepo.recordPayment({
        patientId: payload.patientId,
        therapistId: payload.therapistId ?? null,
        budgetId: payload.budgetId ?? null,
        appointmentId: payload.appointmentId,
        concept: payload.concept,
        conceptType: payload.conceptType,
        sessionsCount: payload.sessionsCount ?? 0,
        lineItems: payload.lineItems ?? [],
        paymentSplits: payload.paymentSplits ?? [],
        methodName: payload.methodName,
        currency: payload.currency,
        amountUsd: frozenUsd,
        amountBs: frozenBs,
        exchangeRate: frozenRate,
        reference: payload.reference?.trim() || undefined,
      });

      this.state.update((s) => ({
        ...s,
        payments: [saved, ...s.payments],
      }));
      return saved;
    }

    const record: PaymentRecord = {
      id: `pay-${Date.now()}`,
      date: this.todayIso,
      time: timeStr,
      patientId: payload.patientId,
      therapistId: payload.therapistId ?? null,
      budgetId: payload.budgetId ?? null,
      concept: payload.concept,
      conceptType: payload.conceptType,
      sessionsCount: payload.sessionsCount ?? 0,
      lineItems: payload.lineItems ?? [],
      paymentSplits: payload.paymentSplits ?? [],
      appointmentId: payload.appointmentId,
      methodId: payload.methodId,
      methodName: payload.methodName,
      currency: payload.currency,
      amountUsd: frozenUsd,
      amountBs: frozenBs,
      exchangeRate: frozenRate,
      reference: payload.reference?.trim() || undefined,
    };

    this.state.update((s) => ({
      ...s,
      payments: [record, ...s.payments],
    }));

    return record;
  }

  buildWhatsAppUrl(phone: string, message: string): string {
    const digits = phone.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  resetDemoData(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignorar
    }
    this.activeSessionAppointmentId.set(null);
    this.selectedPatientId.set('pat-1');
    this.state.set(createInitialClinicState());
  }
}
