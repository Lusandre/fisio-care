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
    this.todayPayments()
      .filter((p) => p.currency === 'USD')
      .reduce((acc, p) => acc + p.amountUsd, 0),
  );

  readonly todayBsTotal = computed(() =>
    this.todayPayments()
      .filter((p) => p.currency === 'Bs')
      .reduce((acc, p) => acc + p.amountBs, 0),
  );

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

  quickCreatePatient(payload: {
    fullName: string;
    cedula: string;
    phone: string;
  }): Patient {
    const newPatient: Patient = {
      id: `pat-${Date.now()}`,
      fullName: payload.fullName.trim(),
      cedula: payload.cedula.trim(),
      phone: payload.phone.trim(),
      emergencyContactName: 'Por registrar',
      emergencyContactPhone: payload.phone.trim(),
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

    return newPatient;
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

  addPayment(payload: {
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
  }): PaymentRecord {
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

    const record: PaymentRecord = {
      id: `pay-${Date.now()}`,
      date: this.todayIso,
      time: timeStr,
      patientId: payload.patientId,
      concept: payload.concept,
      conceptType: payload.conceptType,
      appointmentId: payload.appointmentId,
      methodId: payload.methodId,
      methodName: payload.methodName,
      currency: payload.currency,
      amountUsd: frozenUsd,
      amountBs: frozenBs,
      exchangeRate: frozenRate,
      reference: payload.reference?.trim() || undefined,
    };

    this.state.update((s) => {
      let updatedPatients = s.patients;
      if (payload.conceptType === 'Paquete 10 sesiones') {
        updatedPatients = s.patients.map((p) =>
          p.id === payload.patientId
            ? {
                ...p,
                activePackage: {
                  id: `pkg-${Date.now()}`,
                  name: 'Paquete 10 Sesiones Fisioterapia',
                  totalSessions: 10,
                  remainingSessions:
                    (p.activePackage?.remainingSessions ?? 0) + 10,
                  priceUsd: payload.amountUsd,
                  purchasedAt: this.todayIso,
                },
              }
            : p,
        );
      }

      return {
        ...s,
        patients: updatedPatients,
        payments: [record, ...s.payments],
      };
    });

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
