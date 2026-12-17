import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import {
  STATION_REPOSITORY,
  SessionAlreadyFinalizedError,
} from '../core/repositories/station.repository';
import { MobilityLevel } from '../models/clinic.models';
import {
  AppliedTherapy,
  Station,
  StationId,
  StationSessionDraft,
  TherapyOption,
  WaitingRoomPatient,
} from '../models/station.models';
import { ClinicStateService } from './clinic-state.service';
import { TherapyTimerService } from './therapy-timer.service';

const STATION_STORAGE_KEY = 'fisio_station_v2';

export const THERAPY_CATALOG: TherapyOption[] = [
  {
    id: 'tens',
    name: 'TENS (Analgesia)',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min · 100 Hz',
  },
  {
    id: 'ems',
    name: 'EMS (Fortalecimiento)',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min · 50 Hz',
  },
  {
    id: 'ultrasonido',
    name: 'Ultrasonido',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '8 min · 1 MHz',
  },
  {
    id: 'magnetoterapia',
    name: 'Magnetoterapia',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '25 min · 50 Gauss',
  },
  {
    id: 'compresa',
    name: 'Compresa Caliente',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min',
  },
  {
    id: 'crioterapia',
    name: 'Crioterapia',
    category: 'Agentes Físicos / Electroterapia',
    hasAdditionalCharge: false,
    defaultParamHint: '12 min',
  },
  {
    id: 'ondas-choque',
    name: 'Ondas de Choque',
    category: 'Alta Tecnología',
    hasAdditionalCharge: true,
    defaultParamHint: '2000 disparos',
  },
  {
    id: 'tecarterapia',
    name: 'Tecarterapia',
    category: 'Alta Tecnología',
    hasAdditionalCharge: true,
    defaultParamHint: '15 min',
  },
  {
    id: 'laser-alta',
    name: 'Láser Alta Potencia',
    category: 'Alta Tecnología',
    hasAdditionalCharge: true,
    defaultParamHint: '6 min · 12 J/cm²',
  },
  {
    id: 'masoterapia',
    name: 'Masoterapia / Terapia Manual',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: '15 min',
  },
  {
    id: 'puncion-seca',
    name: 'Punción Seca',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Puntos gatillo',
  },
  {
    id: 'kinesiotape',
    name: 'Kinesiotape',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Vendaje neuromuscular',
  },
  {
    id: 'movilizacion',
    name: 'Movilización Articular',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Grado II–III',
  },
];

function createEmptyEightStations(): Station[] {
  return Array.from({ length: 8 }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `camilla-${num}` as StationId,
      name: `Camilla ${num}`,
      shortLabel: `C${num}`,
      status: 'Libre',
      patientId: null,
      appointmentId: null,
      therapistId: null,
      therapistName: null,
      startedAtMs: null,
    };
  });
}

@Injectable({
  providedIn: 'root',
})
export class PhysioStationService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly clinicState = inject(ClinicStateService);
  private readonly timerService = inject(TherapyTimerService);
  private readonly auth = inject(AuthService);
  private readonly stationRepo = inject(STATION_REPOSITORY, { optional: true });

  readonly therapyCatalog = THERAPY_CATALOG;

  private readonly _stations = signal<Station[]>(createEmptyEightStations());
  private readonly _drafts = signal<Record<string, StationSessionDraft>>({});
  readonly selectedStationId = signal<StationId | null>(null);
  readonly adminTherapistFilter = signal<string>('all');
  readonly nowMs = signal<number>(Date.now());
  readonly saving = signal<boolean>(false);
  readonly actionError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly stations = this._stations.asReadonly();

  readonly isAdminView = computed(() => this.auth.role() === 'admin');

  readonly effectiveTherapistFilter = computed<string | null>(() => {
    if (this.isAdminView()) {
      const f = this.adminTherapistFilter();
      return f === 'all' ? null : f;
    }
    return this.auth.profile()?.id ?? null;
  });

  readonly occupiedStations = computed(() =>
    this._stations().filter((s) => s.status === 'Ocupada' && s.patientId !== null),
  );

  readonly freeStations = computed(() =>
    this._stations().filter((s) => s.status === 'Libre'),
  );

  readonly waitingPatients = computed<WaitingRoomPatient[]>(() => {
    const today = this.clinicState.todayIso;
    const therapistFilter = this.effectiveTherapistFilter();
    const occupiedAppointmentIds = new Set(
      this.occupiedStations()
        .map((s) => s.appointmentId)
        .filter((id): id is string => Boolean(id)),
    );

    return this.clinicState
      .appointments()
      .filter((apt) => {
        if (apt.date !== today) return false;
        if (apt.status !== 'Confirmada' && apt.status !== 'En sala') return false;
        if (occupiedAppointmentIds.has(apt.id)) return false;
        if (therapistFilter && apt.therapistId !== therapistFilter) return false;
        return true;
      })
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((apt) => this.mapAppointmentToWaitingPatient(apt.id, 'En espera'))
      .filter((wp): wp is WaitingRoomPatient => wp !== null);
  });

  readonly patients = computed<WaitingRoomPatient[]>(() => {
    const occupied = this.occupiedStations()
      .map((st) =>
        st.appointmentId
          ? this.mapAppointmentToWaitingPatient(st.appointmentId, 'En camilla')
          : st.patientId
            ? this.mapClinicPatientToWaiting(st.patientId, st.therapistId, 'En camilla')
            : null,
      )
      .filter((wp): wp is WaitingRoomPatient => wp !== null);

    return [...occupied, ...this.waitingPatients()];
  });

  readonly activePatientStation = computed<Station | null>(() => {
    const stId = this.selectedStationId();
    if (!stId) return null;
    const st = this._stations().find((s) => s.id === stId);
    return st && st.status === 'Ocupada' && st.patientId ? st : null;
  });

  readonly activePatient = computed<WaitingRoomPatient | null>(() => {
    const st = this.activePatientStation();
    if (!st || !st.patientId) return null;
    if (st.appointmentId) {
      return this.mapAppointmentToWaitingPatient(st.appointmentId, 'En camilla');
    }
    return this.mapClinicPatientToWaiting(st.patientId, st.therapistId, 'En camilla');
  });

  readonly activeDraft = computed<StationSessionDraft | null>(() => {
    const patient = this.activePatient();
    if (!patient) return null;
    return (
      this._drafts()[patient.id] ?? {
        patientId: patient.id,
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [],
      }
    );
  });

  readonly hasAdditionalTechSelected = computed(() =>
    (this.activeDraft()?.appliedTherapies ?? []).some((t) => t.hasAdditionalCharge),
  );

  constructor() {
    const timer = setInterval(() => this.nowMs.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    this.loadLocalDrafts();

    effect(() => {
      const drafts = this._drafts();
      try {
        localStorage.setItem(STATION_STORAGE_KEY, JSON.stringify(drafts));
      } catch {
        // Ignorar errores de almacenamiento
      }
    });

    effect(() => {
      if (environment.useSupabase && this.auth.user() && this.stationRepo) {
        void this.refreshStationsFromSupabase();
      }
    });
  }

  async refreshStationsFromSupabase(): Promise<void> {
    if (!this.stationRepo) return;
    try {
      const loaded = await this.stationRepo.loadStations();
      if (loaded.length > 0) {
        this._stations.set(loaded);
        const currentSel = this.selectedStationId();
        const stillOccupied = loaded.some(
          (s) => s.id === currentSel && s.status === 'Ocupada',
        );
        if (!stillOccupied) {
          const myId = this.effectiveTherapistFilter();
          const preferred =
            loaded.find(
              (s) => s.status === 'Ocupada' && (!myId || s.therapistId === myId),
            ) ?? loaded.find((s) => s.status === 'Ocupada');
          this.selectedStationId.set(preferred?.id ?? null);
        }
      }
    } catch {
      // Mantiene estado local si falla la lectura
    }
  }

  private loadLocalDrafts(): void {
    try {
      const raw = localStorage.getItem(STATION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, StationSessionDraft>;
        if (parsed && typeof parsed === 'object') {
          this._drafts.set(parsed);
        }
      }
    } catch {
      // Ignorar
    }
  }

  private mapAppointmentToWaitingPatient(
    appointmentId: string,
    queueStatus: 'En espera' | 'En camilla',
  ): WaitingRoomPatient | null {
    const apt = this.clinicState.appointments().find((a) => a.id === appointmentId);
    if (!apt) return null;
    const base = this.mapClinicPatientToWaiting(apt.patientId, apt.therapistId, queueStatus);
    if (!base) return null;
    return {
      ...base,
      appointmentId: apt.id,
      appointmentTime: apt.time,
    };
  }

  private mapClinicPatientToWaiting(
    patientId: string,
    therapistId: string | null,
    queueStatus: 'En espera' | 'En camilla',
  ): WaitingRoomPatient | null {
    const pat = this.clinicState.getPatientById(patientId);
    if (!pat) return null;
    const therapist = therapistId ? this.clinicState.getTherapistById(therapistId) : null;
    const pkg = pat.activePackage;

    return {
      id: pat.id,
      clinicPatientId: pat.id,
      fullName: pat.fullName,
      cedula: pat.cedula,
      phone: pat.phone,
      shortDiagnosis: pat.clinicalAssessment?.medicalDiagnosis || 'Valoración / Sesión',
      affectedZone:
        pat.clinicalAssessment?.affectedZones?.map((z) => z.zoneName).join(', ') ||
        'Por definir',
      assignedTherapistId: therapistId ?? undefined,
      assignedTherapist: therapist?.fullName ?? 'Fisioterapeuta',
      packageInfo: pkg
        ? {
            name: pkg.name,
            currentSession: Math.min(pkg.totalSessions, pkg.totalSessions - pkg.remainingSessions + 1),
            totalSessions: pkg.totalSessions,
            remainingSessions: pkg.remainingSessions,
          }
        : null,
      queueStatus,
    };
  }

  getPatientById(patientId: string | null): WaitingRoomPatient | null {
    if (!patientId) return null;
    return this.patients().find((p) => p.id === patientId) ??
      this.mapClinicPatientToWaiting(patientId, null, 'En camilla');
  }

  selectStation(stationId: StationId): void {
    const st = this._stations().find((s) => s.id === stationId);
    if (!st || st.status !== 'Ocupada') return;
    this.selectedStationId.set(stationId);
    this.actionError.set(null);
  }

  async assignAppointmentToStation(
    appointmentId: string,
    stationId: StationId,
  ): Promise<boolean> {
    this.actionError.set(null);
    this.successMessage.set(null);

    const apt = this.clinicState.appointments().find((a) => a.id === appointmentId);
    if (!apt) {
      this.actionError.set('No se encontró la cita seleccionada.');
      return false;
    }

    const therapist = this.clinicState.getTherapistById(apt.therapistId);
    const now = Date.now();

    if (environment.useSupabase && this.stationRepo && this.auth.user()) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.actionError.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return false;
      }

      try {
        await this.stationRepo.assignStation(stationId, {
          patientId: apt.patientId,
          appointmentId: apt.id,
          therapistId: apt.therapistId,
        });
        const statusRes = await this.clinicState.updateAppointmentStatus(apt.id, 'En sala');
        if (!statusRes.ok) {
          this.actionError.set(
            statusRes.error ?? 'No se pudo actualizar el estado de la cita.',
          );
          await this.refreshStationsFromSupabase();
          return false;
        }
      } catch (err) {
        this.actionError.set(
          toFriendlyNetworkError(err, 'No se pudo asignar la camilla en Supabase.'),
        );
        await this.refreshStationsFromSupabase();
        return false;
      }
    } else {
      await this.clinicState.updateAppointmentStatus(apt.id, 'En sala');
    }

    this._stations.update((list) =>
      list.map((s) =>
        s.id === stationId
          ? {
              ...s,
              status: 'Ocupada',
              patientId: apt.patientId,
              appointmentId: apt.id,
              therapistId: apt.therapistId,
              therapistName: therapist?.fullName ?? 'Fisioterapeuta',
              startedAtMs: now,
            }
          : s,
      ),
    );

    this.ensureDraft(apt.patientId);
    this.selectedStationId.set(stationId);

    return true;
  }

  async startFromAppointment(appointmentId: string): Promise<void> {
    const alreadyInBed = this._stations().find(
      (s) => s.status === 'Ocupada' && s.appointmentId === appointmentId,
    );
    if (alreadyInBed) {
      this.selectedStationId.set(alreadyInBed.id);
      return;
    }

    const freeBed = this.freeStations()[0];
    if (!freeBed) {
      this.actionError.set('Todas las camillas están ocupadas en este momento.');
      return;
    }

    await this.assignAppointmentToStation(appointmentId, freeBed.id);
  }

  async moveActivePatientToStation(targetStationId: StationId): Promise<void> {
    const current = this.activePatientStation();
    if (!current || current.id === targetStationId) return;
    const target = this._stations().find((s) => s.id === targetStationId);
    if (!target || target.status !== 'Libre') return;

    this.actionError.set(null);

    if (environment.useSupabase && this.stationRepo && this.auth.user() && current.patientId && current.therapistId) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.actionError.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return;
      }

      try {
        await this.stationRepo.releaseStation(current.id);
        await this.stationRepo.assignStation(targetStationId, {
          patientId: current.patientId,
          appointmentId: current.appointmentId ?? undefined,
          therapistId: current.therapistId,
        });
      } catch (err) {
        this.actionError.set(
          toFriendlyNetworkError(err, 'No se pudo mover el paciente de camilla.'),
        );
        await this.refreshStationsFromSupabase();
        return;
      }
    }

    this._stations.update((list) =>
      list.map((s) => {
        if (s.id === current.id) {
          return {
            ...s,
            status: 'Libre',
            patientId: null,
            appointmentId: null,
            therapistId: null,
            therapistName: null,
            startedAtMs: null,
          };
        }
        if (s.id === targetStationId) {
          return {
            ...s,
            status: 'Ocupada',
            patientId: current.patientId,
            appointmentId: current.appointmentId,
            therapistId: current.therapistId,
            therapistName: current.therapistName,
            startedAtMs: current.startedAtMs,
          };
        }
        return s;
      }),
    );

    this.selectedStationId.set(targetStationId);
  }

  setPainScale(patientId: string, painScale: number): void {
    this.updateDraft(patientId, (d) => ({ ...d, painScale }));
  }

  setMobilityLevel(patientId: string, mobilityLevel: MobilityLevel): void {
    this.updateDraft(patientId, (d) => ({ ...d, mobilityLevel }));
  }

  setClinicalNotes(patientId: string, clinicalNotes: string): void {
    this.updateDraft(patientId, (d) => ({ ...d, clinicalNotes }));
  }

  addTherapy(
    patientId: string,
    option: TherapyOption,
    details?: { zone?: string; parameters?: string },
  ): void {
    const patient = this.getPatientById(patientId);
    this.updateDraft(patientId, (d) => {
      if (d.appliedTherapies.some((t) => t.optionId === option.id)) {
        return d;
      }
      const nextTherapy: AppliedTherapy = {
        optionId: option.id,
        name: option.name,
        category: option.category,
        hasAdditionalCharge: option.hasAdditionalCharge,
        zone: details?.zone?.trim() || patient?.affectedZone || 'Zona tratada',
        parameters: details?.parameters?.trim() ?? option.defaultParamHint,
      };
      return {
        ...d,
        appliedTherapies: [...d.appliedTherapies, nextTherapy],
      };
    });
  }

  removeTherapy(patientId: string, optionId: string): void {
    this.timerService.cancelTimer(patientId, optionId);
    this.updateDraft(patientId, (d) => ({
      ...d,
      appliedTherapies: d.appliedTherapies.filter((t) => t.optionId !== optionId),
    }));
  }

  toggleTherapy(patientId: string, option: TherapyOption): void {
    const patient = this.getPatientById(patientId);
    this.updateDraft(patientId, (d) => {
      const exists = d.appliedTherapies.some((t) => t.optionId === option.id);
      if (exists) {
        this.timerService.cancelTimer(patientId, option.id);
        return {
          ...d,
          appliedTherapies: d.appliedTherapies.filter((t) => t.optionId !== option.id),
        };
      }
      const nextTherapy: AppliedTherapy = {
        optionId: option.id,
        name: option.name,
        category: option.category,
        hasAdditionalCharge: option.hasAdditionalCharge,
        zone: patient?.affectedZone ?? 'Zona tratada',
        parameters: option.defaultParamHint,
      };
      return {
        ...d,
        appliedTherapies: [...d.appliedTherapies, nextTherapy],
      };
    });
  }

  updateTherapyDetail(
    patientId: string,
    optionId: string,
    patch: Partial<Pick<AppliedTherapy, 'zone' | 'parameters'>>,
  ): void {
    this.updateDraft(patientId, (d) => ({
      ...d,
      appliedTherapies: d.appliedTherapies.map((t) =>
        t.optionId === optionId ? { ...t, ...patch } : t,
      ),
    }));
  }

  async finalizeActiveSession(): Promise<boolean> {
    if (this.saving()) return false;

    const station = this.activePatientStation();
    const patient = this.activePatient();
    const draft = this.activeDraft();
    if (!station || !patient || !draft) return false;

    this.saving.set(true);
    this.actionError.set(null);
    this.successMessage.set(null);

    const therapistId =
      station.therapistId ??
      patient.assignedTherapistId ??
      this.auth.profile()?.id ??
      this.clinicState.therapists()[0]?.id ??
      '';

    try {
      if (environment.useSupabase && this.stationRepo && this.auth.user()) {
        await this.stationRepo.finalizeSessionAtomic({
          stationId: station.id,
          appointmentId: station.appointmentId ?? undefined,
          patientId: patient.id,
          therapistId,
          painScale: draft.painScale,
          mobilityLevel: draft.mobilityLevel,
          clinicalNotes: draft.clinicalNotes,
          appliedTherapies: draft.appliedTherapies,
        });

        await Promise.all([
          this.refreshStationsFromSupabase(),
          this.clinicState.refreshFromRepository(),
        ]);
      } else {
        if (station.appointmentId) {
          this.clinicState.updateAppointmentStatus(station.appointmentId, 'Completada');
        }

        this._stations.update((list) =>
          list.map((s) =>
            s.id === station.id
              ? {
                  ...s,
                  status: 'Libre',
                  patientId: null,
                  appointmentId: null,
                  therapistId: null,
                  therapistName: null,
                  startedAtMs: null,
                }
              : s,
          ),
        );
      }

      this._drafts.update((map) => {
        const next = { ...map };
        delete next[patient.id];
        return next;
      });
      this.timerService.clearPatientTimers(patient.id);

      const nextOccupied = this._stations().find((s) => s.status === 'Ocupada');
      this.selectedStationId.set(nextOccupied?.id ?? null);
      this.successMessage.set(
        `Sesión de ${patient.fullName} finalizada. La cita quedó Completada y la ${station.name} quedó libre.`,
      );
      return true;
    } catch (err) {
      if (this.isConcurrencyAlreadyFinalizedError(err)) {
        if (environment.useSupabase && this.stationRepo && this.auth.user()) {
          await Promise.all([
            this.refreshStationsFromSupabase(),
            this.clinicState.refreshFromRepository(),
          ]);
        }

        this._drafts.update((map) => {
          const next = { ...map };
          delete next[patient.id];
          return next;
        });

        const nextOccupied = this._stations().find((s) => s.status === 'Ocupada');
        this.selectedStationId.set(nextOccupied?.id ?? null);
        this.successMessage.set(
          `La sesión de ${patient.fullName} ya había sido registrada. Se actualizó la vista.`,
        );
        return true;
      }

      this.actionError.set(
        toFriendlyNetworkError(err, 'No se pudo finalizar la sesión.'),
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private isConcurrencyAlreadyFinalizedError(err: unknown): boolean {
    if (err instanceof SessionAlreadyFinalizedError) return true;
    if (!(err instanceof Error)) return false;
    const msg = err.message ?? '';
    return (
      msg.includes('23505') ||
      msg.includes('SESSION_ALREADY_FINALIZED') ||
      msg.includes('uq_session_evolutions_appointment_id')
    );
  }

  dismissFeedback(): void {
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '00:00';
    const diffSec = Math.max(0, Math.floor((this.nowMs() - startedAtMs) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  resetDemo(): void {
    try {
      localStorage.removeItem(STATION_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    this._stations.set(createEmptyEightStations());
    this._drafts.set({});
    this.selectedStationId.set(null);
    this.actionError.set(null);
    this.successMessage.set(null);
  }

  private ensureDraft(patientId: string): void {
    if (this._drafts()[patientId]) return;
    this._drafts.update((map) => ({
      ...map,
      [patientId]: {
        patientId,
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [],
      },
    }));
  }

  private updateDraft(
    patientId: string,
    updater: (current: StationSessionDraft) => StationSessionDraft,
  ): void {
    this._drafts.update((map) => {
      const base: StationSessionDraft = map[patientId] ?? {
        patientId,
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [],
      };
      return {
        ...map,
        [patientId]: updater(base),
      };
    });
  }
}
