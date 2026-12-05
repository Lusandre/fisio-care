import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { MobilityLevel } from '../models/clinic.models';
import {
  CompletedSessionSummary,
  HomeExerciseOption,
  StationId,
  StationPersistedState,
  StationSessionDraft,
  TherapyOption,
  WaitingRoomPatient,
} from '../models/station.models';
import { ClinicStateService } from './clinic-state.service';

const STATION_STORAGE_KEY = 'fisio_station_demo_v1';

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
    defaultParamHint: '8 min · 1 MHz / 1.2 W/cm²',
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
    defaultParamHint: '2000 disparos / 2.5 bar',
  },
  {
    id: 'tecarterapia',
    name: 'Tecarterapia',
    category: 'Alta Tecnología',
    hasAdditionalCharge: true,
    defaultParamHint: '15 min · Capacitivo/Resistivo',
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
    defaultParamHint: '15 min · Liberación miofascial',
  },
  {
    id: 'puncion-seca',
    name: 'Punción Seca',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Puntos gatillo activos',
  },
  {
    id: 'kinesiotape',
    name: 'Kinesiotape',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Técnica en Y · Tensión 25%',
  },
  {
    id: 'movilizacion',
    name: 'Movilización Articular',
    category: 'Terapia Manual y Vendajes',
    hasAdditionalCharge: false,
    defaultParamHint: 'Grado II–III Maitland',
  },
];

export const STATION_EXERCISE_CATALOG: HomeExerciseOption[] = [
  { id: 'ex-codman', name: 'Pendular de Codman', defaultSets: 3, defaultReps: '60 seg' },
  { id: 'ex-gluteo', name: 'Puente de glúteos', defaultSets: 3, defaultReps: '12 reps' },
  { id: 'ex-cervical', name: 'Estiramiento cervical', defaultSets: 3, defaultReps: '30 seg c/lado' },
  { id: 'ex-cuad', name: 'Isométrico de cuádriceps', defaultSets: 4, defaultReps: '10 × 6 seg' },
  { id: 'ex-tobillo', name: 'Elevación de talones excéntrica', defaultSets: 3, defaultReps: '15 reps' },
];

function createInitialStationState(): StationPersistedState {
  const now = Date.now();
  return {
    selectedPatientId: 'st-pat-1',
    stations: [
      {
        id: 'camilla-1',
        name: 'Camilla 1',
        shortLabel: 'C1',
        status: 'Ocupada',
        patientId: 'st-pat-1',
        therapistName: 'Lic. Valeria Mendoza',
        startedAtMs: now - 8 * 60 * 1000 - 24 * 1000,
      },
      {
        id: 'camilla-2',
        name: 'Camilla 2',
        shortLabel: 'C2',
        status: 'Ocupada',
        patientId: 'st-pat-2',
        therapistName: 'Lic. Carlos Pérez',
        startedAtMs: now - 12 * 60 * 1000 - 10 * 1000,
      },
      {
        id: 'camilla-3',
        name: 'Camilla 3',
        shortLabel: 'C3',
        status: 'Libre',
        patientId: null,
        therapistName: null,
        startedAtMs: null,
      },
      {
        id: 'gimnasio',
        name: 'Zona Gimnasio / Colchoneta',
        shortLabel: 'GIM',
        status: 'Libre',
        patientId: null,
        therapistName: null,
        startedAtMs: null,
      },
    ],
    patients: [
      {
        id: 'st-pat-1',
        clinicPatientId: 'pat-3',
        appointmentId: 'apt-3',
        fullName: 'Andrea Valentina Torres',
        age: 31,
        phone: '+58 424 555 7712',
        shortDiagnosis: 'Tendinopatía del supraespinoso',
        affectedZone: 'Hombro Der.',
        assignedTherapist: 'Lic. Carlos Pérez',
        packageInfo: null,
        queueStatus: 'En camilla',
      },
      {
        id: 'st-pat-2',
        clinicPatientId: 'pat-2',
        appointmentId: 'apt-2',
        fullName: 'José Gregorio Ramírez',
        age: 46,
        phone: '+58 412 555 3490',
        shortDiagnosis: 'Lumbalgia mecánica L4-L5',
        affectedZone: 'Columna Lumbar',
        assignedTherapist: 'Lic. Valeria Mendoza',
        packageInfo: {
          name: 'Paquete Lumbar',
          currentSession: 7,
          totalSessions: 10,
          remainingSessions: 4,
        },
        queueStatus: 'En camilla',
      },
      {
        id: 'st-pat-3',
        clinicPatientId: 'pat-5',
        appointmentId: 'apt-5',
        fullName: 'Camila Sofía Briceño',
        age: 24,
        phone: '+58 412 555 6120',
        shortDiagnosis: 'Esguince lateral de tobillo grado II',
        affectedZone: 'Tobillo Izq.',
        assignedTherapist: 'Lic. Carlos Pérez',
        packageInfo: null,
        queueStatus: 'En espera',
      },
    ],
    drafts: {
      'st-pat-1': {
        patientId: 'st-pat-1',
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [
          {
            optionId: 'compresa',
            name: 'Compresa Caliente',
            category: 'Agentes Físicos / Electroterapia',
            hasAdditionalCharge: false,
            zone: 'Hombro Der.',
            parameters: '15 min',
          },
        ],
        homeExercises: [
          {
            exerciseId: 'ex-codman',
            name: 'Pendular de Codman',
            sets: 3,
            reps: '60 seg',
          },
        ],
      },
      'st-pat-2': {
        patientId: 'st-pat-2',
        painScale: 6,
        mobilityLevel: 'Muy limitada',
        clinicalNotes: '',
        appliedTherapies: [
          {
            optionId: 'tens',
            name: 'TENS (Analgesia)',
            category: 'Agentes Físicos / Electroterapia',
            hasAdditionalCharge: false,
            zone: 'Zona Lumbar',
            parameters: '15 min · 100 Hz',
          },
        ],
        homeExercises: [
          {
            exerciseId: 'ex-gluteo',
            name: 'Puente de glúteos',
            sets: 3,
            reps: '12 reps',
          },
        ],
      },
      'st-pat-3': {
        patientId: 'st-pat-3',
        painScale: 4,
        mobilityLevel: 'Funcional',
        clinicalNotes: '',
        appliedTherapies: [],
        homeExercises: [],
      },
    },
  };
}

@Injectable({
  providedIn: 'root',
})
export class PhysioStationService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly clinicState = inject(ClinicStateService);

  private readonly state = signal<StationPersistedState>(this.loadInitialState());
  readonly nowMs = signal<number>(Date.now());
  readonly lastCompletedSummary = signal<CompletedSessionSummary | null>(null);

  readonly therapyCatalog = THERAPY_CATALOG;
  readonly exerciseCatalog = STATION_EXERCISE_CATALOG;

  readonly stations = computed(() => this.state().stations);
  readonly patients = computed(() => this.state().patients);
  readonly selectedPatientId = computed(() => this.state().selectedPatientId);

  readonly waitingPatients = computed(() =>
    this.patients().filter((p) => p.queueStatus === 'En espera'),
  );

  readonly activePatient = computed(() => {
    const id = this.selectedPatientId();
    return this.patients().find((p) => p.id === id) ?? null;
  });

  readonly activePatientStation = computed(() => {
    const pid = this.selectedPatientId();
    if (!pid) return null;
    return this.stations().find((s) => s.patientId === pid) ?? null;
  });

  readonly activeDraft = computed<StationSessionDraft | null>(() => {
    const pid = this.selectedPatientId();
    if (!pid) return null;
    return (
      this.state().drafts[pid] ?? {
        patientId: pid,
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [],
        homeExercises: [],
      }
    );
  });

  readonly hasAdditionalTechSelected = computed(() =>
    (this.activeDraft()?.appliedTherapies ?? []).some((t) => t.hasAdditionalCharge),
  );

  constructor() {
    const timer = setInterval(() => {
      this.nowMs.set(Date.now());
    }, 1000);

    this.destroyRef.onDestroy(() => clearInterval(timer));

    effect(() => {
      const snapshot = this.state();
      try {
        localStorage.setItem(STATION_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de almacenamiento
      }
    });
  }

  private loadInitialState(): StationPersistedState {
    try {
      const raw = localStorage.getItem(STATION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StationPersistedState;
        if (parsed && Array.isArray(parsed.stations) && Array.isArray(parsed.patients)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return createInitialStationState();
  }

  getPatientById(id: string | null): WaitingRoomPatient | undefined {
    if (!id) return undefined;
    return this.patients().find((p) => p.id === id);
  }

  formatElapsed(startedAtMs: number | null): string {
    if (!startedAtMs) return '00:00';
    const diffSec = Math.max(0, Math.floor((this.nowMs() - startedAtMs) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  /**
   * Inicia atención desde una cita de la Agenda:
   * marca la cita como 'En sala' y asigna al paciente a una camilla libre (o cola de espera).
   */
  startFromAppointment(appointmentId: string): void {
    const apt = this.clinicState.appointments().find((a) => a.id === appointmentId);
    if (!apt) return;

    const clinicPatient = this.clinicState.getPatientById(apt.patientId);
    const therapist = this.clinicState.getTherapistById(apt.therapistId);
    if (!clinicPatient) return;

    this.clinicState.updateAppointmentStatus(appointmentId, 'En sala');

    const existing = this.patients().find(
      (p) => p.appointmentId === appointmentId || p.clinicPatientId === clinicPatient.id,
    );

    if (existing && existing.queueStatus !== 'Finalizado') {
      this.state.update((s) => ({
        ...s,
        selectedPatientId: existing.id,
        patients: s.patients.map((p) =>
          p.id === existing.id ? { ...p, appointmentId } : p,
        ),
      }));
      if (existing.queueStatus === 'En espera') {
        const free = this.stations().find((st) => st.status === 'Libre');
        if (free) {
          this.assignPatientToStation(existing.id, free.id);
        }
      }
      return;
    }

    const newId = `st-pat-${Date.now()}`;
    const zonesText =
      clinicPatient.clinicalAssessment.affectedZones
        .map((z) => `${z.zoneName} (${z.laterality})`)
        .join(', ') || apt.therapyType;

    const pkg = clinicPatient.activePackage;
    const newWaitingPatient: WaitingRoomPatient = {
      id: newId,
      clinicPatientId: clinicPatient.id,
      appointmentId,
      fullName: clinicPatient.fullName,
      age: 35,
      phone: clinicPatient.phone,
      shortDiagnosis: clinicPatient.clinicalAssessment.medicalDiagnosis,
      affectedZone: zonesText,
      assignedTherapist: therapist?.fullName ?? 'Fisioterapeuta',
      packageInfo: pkg
        ? {
            name: pkg.name,
            currentSession: pkg.totalSessions - pkg.remainingSessions + 1,
            totalSessions: pkg.totalSessions,
            remainingSessions: pkg.remainingSessions,
          }
        : null,
      queueStatus: 'En espera',
    };

    this.state.update((s) => ({
      ...s,
      patients: [...s.patients, newWaitingPatient],
      drafts: {
        ...s.drafts,
        [newId]: {
          patientId: newId,
          painScale: 5,
          mobilityLevel: 'Moderada',
          clinicalNotes: '',
          appliedTherapies: [],
          homeExercises: [],
        },
      },
      selectedPatientId: newId,
    }));

    const free = this.stations().find((st) => st.status === 'Libre');
    if (free) {
      this.assignPatientToStation(newId, free.id);
    }
  }

  selectStation(stationId: StationId): void {
    const station = this.stations().find((s) => s.id === stationId);
    if (station?.patientId) {
      this.state.update((s) => ({ ...s, selectedPatientId: station.patientId }));
    }
  }

  selectPatient(patientId: string): void {
    this.state.update((s) => ({ ...s, selectedPatientId: patientId }));
  }

  assignPatientToStation(patientId: string, stationId: StationId): void {
    const patient = this.getPatientById(patientId);
    if (!patient) return;

    this.state.update((s) => ({
      ...s,
      selectedPatientId: patientId,
      stations: s.stations.map((st) => {
        if (st.patientId === patientId) {
          return {
            ...st,
            status: 'Libre',
            patientId: null,
            therapistName: null,
            startedAtMs: null,
          };
        }
        if (st.id === stationId) {
          return {
            ...st,
            status: 'Ocupada',
            patientId,
            therapistName: patient.assignedTherapist,
            startedAtMs: Date.now(),
          };
        }
        return st;
      }),
      patients: s.patients.map((p) =>
        p.id === patientId ? { ...p, queueStatus: 'En camilla' } : p,
      ),
    }));
  }

  moveActivePatientToStation(newStationId: StationId): void {
    const pid = this.selectedPatientId();
    if (!pid) return;
    const target = this.stations().find((s) => s.id === newStationId);
    if (!target || target.status === 'Ocupada') return;

    const currentStation = this.activePatientStation();
    const preservedStart = currentStation?.startedAtMs ?? Date.now();
    const patient = this.activePatient();

    this.state.update((s) => ({
      ...s,
      stations: s.stations.map((st) => {
        if (st.patientId === pid) {
          return {
            ...st,
            status: 'Libre',
            patientId: null,
            therapistName: null,
            startedAtMs: null,
          };
        }
        if (st.id === newStationId) {
          return {
            ...st,
            status: 'Ocupada',
            patientId: pid,
            therapistName: patient?.assignedTherapist ?? 'Fisioterapeuta',
            startedAtMs: preservedStart,
          };
        }
        return st;
      }),
    }));
  }

  private updateDraft(
    patientId: string,
    updater: (draft: StationSessionDraft) => StationSessionDraft,
  ): void {
    this.state.update((s) => {
      const existing: StationSessionDraft = s.drafts[patientId] ?? {
        patientId,
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: '',
        appliedTherapies: [],
        homeExercises: [],
      };
      return {
        ...s,
        drafts: {
          ...s.drafts,
          [patientId]: updater(existing),
        },
      };
    });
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

  toggleTherapy(patientId: string, option: TherapyOption): void {
    const patient = this.getPatientById(patientId);
    this.updateDraft(patientId, (d) => {
      const exists = d.appliedTherapies.some((t) => t.optionId === option.id);
      if (exists) {
        return {
          ...d,
          appliedTherapies: d.appliedTherapies.filter((t) => t.optionId !== option.id),
        };
      }
      return {
        ...d,
        appliedTherapies: [
          ...d.appliedTherapies,
          {
            optionId: option.id,
            name: option.name,
            category: option.category,
            hasAdditionalCharge: option.hasAdditionalCharge,
            zone: patient?.affectedZone ?? '',
            parameters: option.defaultParamHint,
          },
        ],
      };
    });
  }

  updateTherapyDetail(
    patientId: string,
    optionId: string,
    patch: { zone?: string; parameters?: string },
  ): void {
    this.updateDraft(patientId, (d) => ({
      ...d,
      appliedTherapies: d.appliedTherapies.map((t) =>
        t.optionId === optionId ? { ...t, ...patch } : t,
      ),
    }));
  }

  toggleExercise(patientId: string, option: HomeExerciseOption): void {
    this.updateDraft(patientId, (d) => {
      const exists = d.homeExercises.some((e) => e.exerciseId === option.id);
      if (exists) {
        return {
          ...d,
          homeExercises: d.homeExercises.filter((e) => e.exerciseId !== option.id),
        };
      }
      return {
        ...d,
        homeExercises: [
          ...d.homeExercises,
          {
            exerciseId: option.id,
            name: option.name,
            sets: option.defaultSets,
            reps: option.defaultReps,
          },
        ],
      };
    });
  }

  updateExercise(
    patientId: string,
    exerciseId: string,
    patch: { sets?: number; reps?: string },
  ): void {
    this.updateDraft(patientId, (d) => ({
      ...d,
      homeExercises: d.homeExercises.map((e) =>
        e.exerciseId === exerciseId ? { ...e, ...patch } : e,
      ),
    }));
  }

  finalizeSession(patientId: string): CompletedSessionSummary | null {
    const patient = this.getPatientById(patientId);
    const draft = this.state().drafts[patientId];
    if (!patient || !draft) return null;

    const station = this.stations().find((s) => s.patientId === patientId);
    const durationFormatted = this.formatElapsed(station?.startedAtMs ?? null);

    const additionalTechNames = draft.appliedTherapies
      .filter((t) => t.hasAdditionalCharge)
      .map((t) => t.name);

    const therapiesText =
      draft.appliedTherapies.length > 0
        ? draft.appliedTherapies
            .map(
              (t) =>
                `• ${t.name}${t.zone ? ` (${t.zone})` : ''}${
                  t.parameters ? ` — ${t.parameters}` : ''
                }`,
            )
            .join('\n')
        : '• Evaluación y manejo clínico general';

    const exercisesText =
      draft.homeExercises.length > 0
        ? draft.homeExercises
            .map((e, idx) => `${idx + 1}. *${e.name}*: ${e.sets} series × ${e.reps}`)
            .join('\n')
        : 'Sin ejercicios asignados para hoy.';

    const message = `Hola ${patient.fullName}, resumen de tu sesión hoy en FisioCare:\n\n*Terapias aplicadas:*\n${therapiesText}\n\n*Rutina recomendada en casa:*\n${exercisesText}\n\nAnte cualquier molestia inusual, escríbenos antes de continuar.`;
    const digits = patient.phone.replace(/\D/g, '');
    const whatsAppUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

    // Sincronizar evolución y cierre de cita con ClinicStateService (Historia Clínica + Agenda)
    if (patient.clinicPatientId) {
      const therapistObj = this.clinicState
        .therapists()
        .find((t) => t.fullName === patient.assignedTherapist);

      const appliedSummary = draft.appliedTherapies.map((t) => t.name).join(', ');
      const notes =
        draft.clinicalNotes.trim() ||
        (appliedSummary
          ? `Técnicas aplicadas en ${station?.name ?? 'sala'}: ${appliedSummary}.`
          : `Sesión completada en ${station?.name ?? 'sala'}.`);

      this.clinicState.addSessionEvolution({
        appointmentId: patient.appointmentId,
        patientId: patient.clinicPatientId,
        therapistId: therapistObj?.id ?? this.clinicState.therapists()[0]?.id ?? 'th-1',
        painScale: draft.painScale,
        mobilityLevel: draft.mobilityLevel,
        mobilityNotes: `Atención en ${station?.name ?? 'sala'} (${durationFormatted})`,
        clinicalNotes: notes,
        homeRoutine: draft.homeExercises.map((e) => ({
          exerciseId: e.exerciseId,
          name: e.name,
          sets: e.sets,
          reps: e.reps,
          notes: '',
        })),
        completeAppointment: Boolean(patient.appointmentId),
      });
    }

    const updatedClinicPatient = patient.clinicPatientId
      ? this.clinicState.getPatientById(patient.clinicPatientId)
      : undefined;

    const newRemaining = updatedClinicPatient?.activePackage
      ? updatedClinicPatient.activePackage.remainingSessions
      : patient.packageInfo && patient.packageInfo.remainingSessions > 0
        ? patient.packageInfo.remainingSessions - 1
        : patient.packageInfo?.remainingSessions ?? null;

    const totalSessions =
      updatedClinicPatient?.activePackage?.totalSessions ??
      patient.packageInfo?.totalSessions ??
      null;

    const summary: CompletedSessionSummary = {
      patientName: patient.fullName,
      patientPhone: patient.phone,
      stationName: station?.name ?? 'Sala',
      durationFormatted,
      painScale: draft.painScale,
      mobilityLevel: draft.mobilityLevel,
      appliedTherapies: draft.appliedTherapies,
      homeExercises: draft.homeExercises,
      hasAdditionalTechCharge: additionalTechNames.length > 0,
      additionalTechNames,
      remainingPackageSessions: newRemaining,
      totalPackageSessions: totalSessions,
      whatsAppUrl,
    };

    this.state.update((s) => {
      const updatedStations = s.stations.map((st) =>
        st.patientId === patientId
          ? {
              ...st,
              status: 'Libre' as const,
              patientId: null,
              therapistName: null,
              startedAtMs: null,
            }
          : st,
      );

      const updatedPatients = s.patients.map((p) => {
        if (p.id !== patientId) return p;
        return {
          ...p,
          queueStatus: 'Finalizado' as const,
          packageInfo: p.packageInfo
            ? {
                ...p.packageInfo,
                currentSession: Math.min(
                  p.packageInfo.totalSessions,
                  p.packageInfo.currentSession + 1,
                ),
                remainingSessions: newRemaining ?? Math.max(0, p.packageInfo.remainingSessions - 1),
              }
            : null,
        };
      });

      const nextOccupied = updatedStations.find((st) => st.patientId !== null);
      return {
        ...s,
        stations: updatedStations,
        patients: updatedPatients,
        selectedPatientId: nextOccupied?.patientId ?? null,
      };
    });

    this.lastCompletedSummary.set(summary);
    return summary;
  }

  dismissSummary(): void {
    this.lastCompletedSummary.set(null);
  }

  resetDemo(): void {
    try {
      localStorage.removeItem(STATION_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    this.lastCompletedSummary.set(null);
    this.state.set(createInitialStationState());
  }
}
