import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { CLINIC_REPOSITORY } from '../core/repositories/clinic.repository';
import { isWeekendIso } from '../shared/utils/date.utils';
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
  PatientExtraBalance,
  PatientTreatmentBalance,
  PaymentMethodName,
  PaymentRecord,
  SessionEvolution,
  TherapyType,
  normalizeExtraTreatment,
} from '../models/clinic.models';

const STORAGE_KEY = 'fisio_clinic_demo_v1';

@Injectable({
  providedIn: 'root',
})
export class ClinicStateService {
  private readonly clinicRepo = inject(CLINIC_REPOSITORY, { optional: true });
  private readonly auth = inject(AuthService);
  private readonly errorNotifications = inject(ErrorNotificationService);
  private inFlightRefresh: Promise<void> | null = null;

  private readonly state = signal<ClinicPersistedState>(this.loadInitialState());

  readonly patients = computed(() => this.state().patients);
  readonly therapists = computed(() => this.state().therapists);
  private readonly patientsById = computed(
    () => new Map(this.patients().map((p) => [p.id, p])),
  );
  private readonly therapistsById = computed(
    () => new Map(this.therapists().map((t) => [t.id, t])),
  );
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
    this.payments().filter((p) => p.date === this.todayIso && p.status !== 'voided'),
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
      if (pay.status === 'voided') continue;
      if (pay.budgetId) {
        map.set(pay.budgetId, (map.get(pay.budgetId) ?? 0) + pay.amountUsd);
      }
    }
    return map;
  });

  readonly patientBalancesMap = computed(() => {
    const map = new Map<string, PatientTreatmentBalance>();
    const allPatients = this.patients();
    const allPayments = this.payments();
    const allEvolutions = this.evolutions();

    const ensureEntry = (pid: string) => {
      let entry = map.get(pid);
      if (!entry) {
        entry = {
          sessionsPaid: 0,
          sessionsUsed: 0,
          sessionsBalance: 0,
          extras: [],
          hasPositiveBalance: false,
        };
        map.set(pid, entry);
      }
      return entry;
    };

    const extrasByPatient = new Map<string, Map<string, PatientExtraBalance>>();
    const ensureExtra = (pid: string, rawName: string): PatientExtraBalance => {
      let pMap = extrasByPatient.get(pid);
      if (!pMap) {
        pMap = new Map<string, PatientExtraBalance>();
        extrasByPatient.set(pid, pMap);
      }
      const { key, label } = normalizeExtraTreatment(rawName);
      let item = pMap.get(key);
      if (!item) {
        item = { key, label, paid: 0, used: 0, balance: 0 };
        pMap.set(key, item);
      }
      return item;
    };

    for (const p of allPatients) {
      ensureEntry(p.id);
    }

    for (const pay of allPayments) {
      if (pay.status === 'voided') continue;
      const entry = ensureEntry(pay.patientId);
      const explicitSessions = pay.sessionsCount ?? 0;
      if (explicitSessions > 0) {
        entry.sessionsPaid += explicitSessions;
      } else if (pay.conceptType === 'Cita individual') {
        entry.sessionsPaid += 1;
      }

      for (const line of pay.lineItems ?? []) {
        if (line.kind === 'extra' && line.quantity > 0) {
          const ex = ensureExtra(pay.patientId, line.description);
          ex.paid += line.quantity;
        }
      }
    }

    for (const ev of allEvolutions) {
      const entry = ensureEntry(ev.patientId);
      entry.sessionsUsed += 1;
      for (const therapy of ev.appliedTherapies ?? []) {
        if (therapy.hasAdditionalCharge) {
          const ex = ensureExtra(ev.patientId, therapy.name);
          ex.used += 1;
        }
      }
    }

    for (const [pid, entry] of map.entries()) {
      entry.sessionsBalance = entry.sessionsPaid - entry.sessionsUsed;
      const pExtras = Array.from(extrasByPatient.get(pid)?.values() ?? []).map((ex) => ({
        ...ex,
        balance: ex.paid - ex.used,
      }));
      pExtras.sort((a, b) => b.balance - a.balance || a.label.localeCompare(b.label));
      entry.extras = pExtras;
      entry.hasPositiveBalance =
        entry.sessionsBalance > 0 || pExtras.some((e) => e.balance > 0);
    }

    return map;
  });

  getPatientBalance(patientId: string | null | undefined): PatientTreatmentBalance {
    if (!patientId) {
      return {
        sessionsPaid: 0,
        sessionsUsed: 0,
        sessionsBalance: 0,
        extras: [],
        hasPositiveBalance: false,
      };
    }
    return (
      this.patientBalancesMap().get(patientId) ?? {
        sessionsPaid: 0,
        sessionsUsed: 0,
        sessionsBalance: 0,
        extras: [],
        hasPositiveBalance: false,
      }
    );
  }

  constructor() {
    effect(() => {
      if (environment.useSupabase) {
        return;
      }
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
      } else if (environment.useSupabase && !this.auth.isAuthenticated()) {
        this.state.update((s) => ({
          ...s,
          patients: [],
          appointments: [],
          evolutions: [],
          payments: [],
        }));
      }
    });
  }

  /** Carga el snapshot completo desde Supabase (pacientes, fisioterapeutas, citas, evoluciones, pagos y tasa BCV). */
  async refreshFromRepository(): Promise<void> {
    if (!environment.useSupabase || !this.clinicRepo) return;
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const request = (async () => {
      try {
        const snapshot = await this.clinicRepo!.loadSnapshot();
        this.state.set(snapshot);
      } catch {
        void this.refreshLatestBcvRate();
      } finally {
        this.inFlightRefresh = null;
      }
    })();

    this.inFlightRefresh = request;
    return request;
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
    if (environment.useSupabase) {
      const base = createInitialClinicState();
      return {
        ...base,
        patients: [],
        appointments: [],
        evolutions: [],
        payments: [],
      };
    }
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
    return this.patientsById().get(id);
  }

  getTherapistById(id: string) {
    return this.therapistsById().get(id);
  }

  setBcvRate(rate: number): void {
    void this.updateManualBcvRate(rate);
  }

  /** Actualiza la tasa BCV manualmente, registra el respaldo en exchange_rates y refresca los Signals al instante. */
  async updateManualBcvRate(newRate: number): Promise<boolean> {
    if (!Number.isFinite(newRate) || newRate <= 0) return false;

    const normalized = Number(newRate.toFixed(4));

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorNotifications.notify({
          title: 'Sin conexión',
          message: 'Sin conexión a internet. No se pudo actualizar la tasa BCV.',
          isChunkError: false,
        });
        return false;
      }

      try {
        const saved = await this.clinicRepo.insertManualExchangeRate(normalized, 'USD_BCV');
        this.state.update((s) => ({
          ...s,
          bcvRate: saved.rate,
          bcvUpdatedAt: saved.recordedAt,
          bcvSource: saved.source,
        }));
        return true;
      } catch (err) {
        this.errorNotifications.notify({
          title: 'Error al guardar Tasa BCV',
          message: toFriendlyNetworkError(err, 'No se pudo actualizar la tasa BCV.'),
          isChunkError: false,
        });
        return false;
      }
    }

    this.state.update((s) => ({
      ...s,
      bcvRate: normalized,
      bcvUpdatedAt: new Date().toISOString(),
      bcvSource: 'manual',
    }));

    return true;
  }

  async updateAppointmentStatus(
    appointmentId: string,
    newStatus: AppointmentStatus,
  ): Promise<{ ok: boolean; error?: string }> {
    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        await this.clinicRepo.updateAppointmentStatus(appointmentId, newStatus);
      } catch (err) {
        return {
          ok: false,
          error: toFriendlyNetworkError(
            err,
            'No se pudo actualizar el estado de la cita.',
          ),
        };
      }
    }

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

    return { ok: true };
  }

  async addAppointment(payload: {
    patientId: string;
    therapistId: string;
    date: string;
    time: string;
    durationMinutes?: number;
    type: AppointmentType;
    therapyType: TherapyType;
    notes?: string;
  }): Promise<{ ok: boolean; appointment?: Appointment; error?: string }> {
    if (isWeekendIso(payload.date)) {
      return { ok: false, error: 'Solo se pueden agendar citas de lunes a viernes.' };
    }
    const duration = payload.durationMinutes ?? 120;

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        const saved = await this.clinicRepo.createAppointment({
          patientId: payload.patientId,
          therapistId: payload.therapistId,
          date: payload.date,
          time: payload.time,
          durationMinutes: duration,
          type: payload.type,
          therapyType: payload.therapyType,
          notes: payload.notes,
        });
        this.state.update((s) => ({
          ...s,
          appointments: [...s.appointments, saved],
        }));
        return { ok: true, appointment: saved };
      } catch (err) {
        return {
          ok: false,
          error: toFriendlyNetworkError(err, 'No se pudo guardar la cita.'),
        };
      }
    }

    const newAppointment: Appointment = {
      id: `apt-${Date.now()}`,
      patientId: payload.patientId,
      therapistId: payload.therapistId,
      date: payload.date,
      time: payload.time,
      durationMinutes: duration,
      type: payload.type,
      therapyType: payload.therapyType,
      status: 'Pendiente',
      notes: payload.notes?.trim() || undefined,
    };

    this.state.update((s) => ({
      ...s,
      appointments: [...s.appointments, newAppointment],
    }));

    return { ok: true, appointment: newAppointment };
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

  async rescheduleAppointment(
    appointmentId: string,
    payload: { date: string; time: string; durationMinutes?: number },
  ): Promise<{ ok: boolean; error?: string }> {
    const current = this.appointments().find((a) => a.id === appointmentId);
    if (!current) {
      return { ok: false, error: 'La cita no existe.' };
    }

    if (isWeekendIso(payload.date)) {
      return { ok: false, error: 'Solo se pueden agendar citas de lunes a viernes.' };
    }

    const duration = payload.durationMinutes ?? current.durationMinutes ?? 60;
    if (duration < 30 || duration > 240) {
      return { ok: false, error: 'La duración debe estar entre 30 y 240 minutos.' };
    }

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        await this.clinicRepo.rescheduleAppointment(appointmentId, {
          date: payload.date,
          time: payload.time,
          durationMinutes: duration,
        });
      } catch (err) {
        return {
          ok: false,
          error: toFriendlyNetworkError(err, 'No se pudo reprogramar la cita.'),
        };
      }
    }

    this.state.update((s) => ({
      ...s,
      appointments: s.appointments.map((a) =>
        a.id === appointmentId
          ? { ...a, date: payload.date, time: payload.time, durationMinutes: duration }
          : a,
      ),
    }));

    return { ok: true };
  }

  async updateAppointment(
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
  ): Promise<{ ok: boolean; error?: string }> {
    const current = this.appointments().find((a) => a.id === appointmentId);
    if (isWeekendIso(payload.date)) {
      return { ok: false, error: 'Solo se pueden agendar citas de lunes a viernes.' };
    }
    const duration = payload.durationMinutes ?? 120;

    if (environment.useSupabase && this.clinicRepo && this.auth.user() && current) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        await this.clinicRepo.updateAppointment(appointmentId, {
          ...payload,
          durationMinutes: duration,
        });
      } catch (err) {
        return {
          ok: false,
          error: toFriendlyNetworkError(err, 'No se pudo actualizar la cita.'),
        };
      }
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
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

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
          error: toFriendlyNetworkError(err, 'No se pudo registrar el paciente.'),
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

  private normalizeCedula(raw: string): string {
    const clean = (raw ?? '').trim().toUpperCase();
    const match = /^(V-|E-)?(.*)$/.exec(clean);
    const prefix = match?.[1] ?? '';
    const digits = (match?.[2] ?? clean).replace(/\D/g, '');
    return digits ? `${prefix}${digits}` : clean;
  }

  private normalizePhone(raw: string): string {
    const digits = (raw ?? '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('58') && digits.length >= 12) return digits.slice(2);
    if (digits.startsWith('0') && digits.length >= 10) return digits.slice(1);
    return digits;
  }

  upsertPatientFromHistory(payload: {
    fullName: string;
    cedula: string;
    phone: string;
    homePhone?: string;
    email?: string;
    birthDate?: string;
    dominantHand?: 'Diestro' | 'Zurdo' | 'Ambidiestro';
    occupation?: string;
    address?: string;
    referredBy?: string;
    medicalDiagnosis: string;
    mainSymptom: string;
    affectedZoneLabels: string[];
  }): Patient {
    const normalizedCedula = this.normalizeCedula(payload.cedula);
    const normalizedPhone = this.normalizePhone(payload.phone);
    const existing = this.patients().find(
      (p) =>
        (normalizedCedula && this.normalizeCedula(p.cedula) === normalizedCedula) ||
        (normalizedPhone.length >= 7 && this.normalizePhone(p.phone) === normalizedPhone),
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

    const hasCompleteFiliation = Boolean(
      payload.birthDate?.trim() && payload.address?.trim() && payload.occupation?.trim(),
    );

    if (existing) {
      const updated: Patient = {
        ...existing,
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        homePhone: payload.homePhone?.trim() || existing.homePhone,
        email: payload.email?.trim() || existing.email,
        birthDate: payload.birthDate?.trim() || existing.birthDate,
        dominantHand: payload.dominantHand ?? existing.dominantHand,
        occupation: payload.occupation?.trim() || existing.occupation,
        address: payload.address?.trim() || existing.address,
        referredBy: payload.referredBy?.trim() || existing.referredBy,
        profileStatus: hasCompleteFiliation ? 'complete' : existing.profileStatus,
        clinicalAssessment: {
          ...existing.clinicalAssessment,
          medicalDiagnosis:
            payload.medicalDiagnosis.trim() || existing.clinicalAssessment.medicalDiagnosis,
          mainSymptom: payload.mainSymptom.trim() || existing.clinicalAssessment.mainSymptom,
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

      if (
        hasCompleteFiliation &&
        environment.useSupabase &&
        this.clinicRepo &&
        this.auth.user()
      ) {
        void this.clinicRepo
          .completePatientProfile(existing.id, {
            fullName: updated.fullName,
            phone: updated.phone,
            homePhone: updated.homePhone,
            email: updated.email,
            birthDate: updated.birthDate ?? '',
            dominantHand: updated.dominantHand ?? 'Diestro',
            occupation: updated.occupation ?? '',
            address: updated.address ?? '',
            referredBy: updated.referredBy,
          })
          .catch(() => {
            // No bloquear el guardado de la historia si falla la sincronización del perfil
          });
      }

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
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
      }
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

  async voidPayment(
    paymentId: string,
    reason: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      return { ok: false, error: 'Indica un motivo de anulación (mínimo 3 caracteres).' };
    }

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          ok: false,
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        const voided = await this.clinicRepo.voidPayment(paymentId, cleanReason);
        this.state.update((s) => ({
          ...s,
          payments: s.payments.map((p) => (p.id === paymentId ? voided : p)),
        }));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: toFriendlyNetworkError(err, 'No se pudo anular el cobro.'),
        };
      }
    }

    const nowIso = new Date().toISOString();
    this.state.update((s) => ({
      ...s,
      payments: s.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'voided',
              voidedAt: nowIso,
              voidedBy: this.auth.profile()?.id,
              voidReason: cleanReason,
            }
          : p,
      ),
    }));
    return { ok: true };
  }

  buildWhatsAppUrl(phone: string, message: string): string {
    const digits = phone.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  async updatePatientBasicInfo(
    patientId: string,
    payload: {
      fullName: string;
      phone: string;
      email?: string;
      address?: string | null;
      representativeName?: string | null;
      representativeDocumentType?: DocumentType | null;
      representativeDocumentNumber?: string | null;
    },
  ): Promise<{ patient?: Patient; error?: string }> {
    const fullName = payload.fullName.trim();
    const phone = payload.phone.trim();
    const email = payload.email?.trim() || undefined;
    const address =
      payload.address !== undefined ? payload.address?.trim() || undefined : undefined;
    const representativeName =
      payload.representativeName !== undefined
        ? payload.representativeName?.trim() || null
        : undefined;
    const representativeDocumentType =
      payload.representativeDocumentType !== undefined
        ? payload.representativeDocumentType
        : undefined;
    const representativeDocumentNumber =
      payload.representativeDocumentNumber !== undefined
        ? payload.representativeDocumentNumber?.trim() || null
        : undefined;

    if (environment.useSupabase && this.clinicRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          error: 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        };
      }

      try {
        const updated = await this.clinicRepo.updatePatientBasicInfo(patientId, {
          fullName,
          phone,
          email,
          ...(payload.address !== undefined ? { address: address ?? null } : {}),
          representativeName,
          representativeDocumentType,
          representativeDocumentNumber,
        });

        this.state.update((s) => ({
          ...s,
          patients: s.patients.map((p) =>
            p.id === patientId
              ? {
                  ...p,
                  fullName: updated.fullName,
                  phone: updated.phone,
                  email: updated.email,
                  address: updated.address,
                  representativeName: updated.representativeName,
                  representativeDocumentType: updated.representativeDocumentType,
                  representativeDocumentNumber: updated.representativeDocumentNumber,
                  cedula: updated.cedula,
                }
              : p,
          ),
        }));

        const merged = this.getPatientById(patientId) ?? updated;
        return { patient: merged };
      } catch (err) {
        return {
          error: toFriendlyNetworkError(
            err,
            'No se pudieron actualizar los datos del paciente.',
          ),
        };
      }
    }

    let updatedPatient: Patient | undefined;
    this.state.update((s) => ({
      ...s,
      patients: s.patients.map((p) => {
        if (p.id !== patientId) return p;
        const nextRepType =
          representativeDocumentType !== undefined
            ? representativeDocumentType
            : p.representativeDocumentType;
        const nextRepNum =
          representativeDocumentNumber !== undefined
            ? representativeDocumentNumber
            : p.representativeDocumentNumber;
        const nextCedula = p.isMinorWithoutId
          ? `Menor (Rep. ${nextRepType ?? 'V'}-${nextRepNum ?? ''})`
          : p.cedula;
        updatedPatient = {
          ...p,
          fullName,
          phone,
          email,
          ...(payload.address !== undefined ? { address } : {}),
          ...(representativeName !== undefined ? { representativeName } : {}),
          ...(representativeDocumentType !== undefined
            ? { representativeDocumentType }
            : {}),
          ...(representativeDocumentNumber !== undefined
            ? { representativeDocumentNumber }
            : {}),
          cedula: nextCedula,
        };
        return updatedPatient;
      }),
    }));

    if (!updatedPatient) {
      return { error: 'Paciente no encontrado.' };
    }
    return { patient: updatedPatient };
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
