import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Patient, SessionEvolution, Therapist } from '../../models/clinic.models';
import {
  AppliedTherapy,
  Station,
  StationId,
  StationSessionDraft,
  TherapyOption,
  WaitingRoomPatient,
} from '../../models/station.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { TherapyTimerService } from '../../services/therapy-timer.service';
import { InitialEvaluationRecord } from '../initial-evaluation/initial-evaluation.models';
import { TherapyTimerDialogResult } from './components/therapy-timer-dialog/therapy-timer-dialog.component';
import { StationComponent } from './station.component';

const STATIONS: Station[] = [
  {
    id: 'camilla-1',
    name: 'Camilla 1',
    shortLabel: 'C1',
    status: 'Ocupada',
    patientId: 'p1',
    appointmentId: 'a1',
    therapistId: 't1',
    therapistName: 'Lcda. Ana',
    startedAtMs: 1_000_000,
  },
  {
    id: 'camilla-2',
    name: 'Camilla 2',
    shortLabel: 'C2',
    status: 'Libre',
    patientId: null,
    appointmentId: null,
    therapistId: null,
    therapistName: null,
    startedAtMs: null,
  },
];

const ACTIVE_PATIENT: WaitingRoomPatient = {
  id: 'p1',
  appointmentId: 'a1',
  fullName: 'María González',
  phone: '04141234567',
  shortDiagnosis: 'Tendinitis',
  affectedZone: 'Hombro Der.',
  assignedTherapist: 'Lcda. Ana',
  packageInfo: null,
  queueStatus: 'En camilla',
};

const MANUAL_OPTION: TherapyOption = {
  id: 'terapia-manual',
  name: 'Terapia Manual',
  category: 'Terapia Manual y Vendajes',
  hasAdditionalCharge: false,
  defaultParamHint: 'Movilización articular',
  requiresTimer: false,
};

const TIMER_OPTION: TherapyOption = {
  id: 'tens',
  name: 'TENS',
  category: 'Agentes Físicos / Electroterapia',
  hasAdditionalCharge: false,
  defaultParamHint: '15 min',
  requiresTimer: true,
};

describe('StationComponent', () => {
  let fixture: ComponentFixture<StationComponent>;
  let component: StationComponent;
  let dialogClosed$: Subject<TherapyTimerDialogResult | undefined>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let stationServiceMock: Record<string, unknown>;
  let timerServiceMock: Record<string, unknown>;
  let selectedPatientIdSig: ReturnType<typeof signal<string>>;

  beforeEach(async () => {
    dialogClosed$ = new Subject<TherapyTimerDialogResult | undefined>();
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: dialogClosed$.asObservable() });
    selectedPatientIdSig = signal<string>('');

    const draftSig = signal<StationSessionDraft | null>({
      patientId: 'p1',
      painScale: 5,
      mobilityLevel: 'Moderada',
      clinicalNotes: '',
      appliedTherapies: [],
    });

    stationServiceMock = {
      isAdminView: signal(true),
      stations: signal<Station[]>(STATIONS),
      occupiedStations: signal<Station[]>([STATIONS[0]]),
      freeStations: signal<Station[]>([STATIONS[1]]),
      waitingPatients: signal<WaitingRoomPatient[]>([
        { ...ACTIVE_PATIENT, id: 'p2', appointmentId: 'a2', fullName: 'Carlos Pérez', queueStatus: 'En espera' },
      ]),
      selectedStationId: signal<StationId | null>('camilla-1'),
      activePatient: signal<WaitingRoomPatient | null>(ACTIVE_PATIENT),
      activePatientStation: signal<Station | null>(STATIONS[0]),
      activeDraft: draftSig,
      adminTherapistFilter: signal('all'),
      therapyCatalog: [MANUAL_OPTION, TIMER_OPTION],
      hasAdditionalTechSelected: signal(false),
      saving: signal(false),
      movingStation: signal(false),
      releasingStation: signal(false),
      assigningAppointmentId: signal<string | null>(null),
      nowMs: signal(1_600_000),
      successMessage: signal<string | null>(null),
      actionError: signal<string | null>(null),
      selectStation: vi.fn(),
      assignAppointmentToStation: vi.fn().mockResolvedValue(true),
      moveActivePatientToStation: vi.fn().mockResolvedValue(true),
      releaseActiveStationToWaiting: vi.fn().mockResolvedValue(true),
      setPainScale: vi.fn(),
      setMobilityLevel: vi.fn(),
      setClinicalNotes: vi.fn(),
      addTherapy: vi.fn(),
      removeTherapy: vi.fn().mockReturnValue({
        optionId: 'terapia-manual',
        name: 'Terapia Manual',
        category: 'Terapia Manual y Vendajes',
        hasAdditionalCharge: false,
        zone: 'Hombro Der.',
        parameters: 'Movilización',
      } satisfies AppliedTherapy),
      restoreTherapy: vi.fn(),
      updateTherapyDetail: vi.fn(),
      finalizeActiveSession: vi.fn().mockResolvedValue(true),
      dismissFeedback: vi.fn(),
      refreshStationsFromSupabase: vi.fn().mockResolvedValue(undefined),
    };

    timerServiceMock = {
      completedAlerts: signal([]),
      getTimerForTherapy: vi.fn().mockReturnValue(null),
      getMostUrgentTimerForPatient: vi.fn().mockReturnValue(null),
      hasRunningTimersForPatient: vi.fn().mockReturnValue(false),
      formatRemaining: vi.fn().mockReturnValue('10:00'),
      startTimer: vi.fn(),
      cancelTimer: vi.fn(),
      restoreTimer: vi.fn(),
      dismissAlert: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [StationComponent],
      providers: [
        provideRouter([]),
        { provide: PhysioStationService, useValue: stationServiceMock },
        { provide: TherapyTimerService, useValue: timerServiceMock },
        {
          provide: ClinicStateService,
          useValue: {
            therapists: signal<Therapist[]>([
              { id: 't1', fullName: 'Lcda. Ana', specialty: 'Fisio', avatarInitials: 'LA' },
            ]),
            patients: signal<Patient[]>([
              {
                id: 'p1',
                fullName: 'María González',
                cedula: 'V-14.222.333',
                phone: '04141234567',
                activePackage: null,
                clinicalAssessment: {
                  weightKg: 65,
                  heightCm: 165,
                  origin: 'Particular',
                  medicalDiagnosis: '',
                  mainSymptom: '',
                  affectedZones: [],
                  updatedAt: '2026-06-01',
                },
              },
            ]),
            evolutions: signal<SessionEvolution[]>([
              {
                id: 'ev1',
                patientId: 'p1',
                therapistId: 't1',
                date: '2026-06-10',
                painScale: 6,
                mobilityLevel: 'Moderada',
                mobilityNotes: '',
                clinicalNotes: '',
                homeRoutine: [],
              },
            ]),
            selectedPatientId: selectedPatientIdSig,
            getPatientById: (id: string) =>
              id === 'p1' ? { id: 'p1', fullName: 'María González', cedula: 'V-14.222.333' } : undefined,
          },
        },
        {
          provide: MedicalHistoriesService,
          useValue: {
            histories: signal<InitialEvaluationRecord[]>([]),
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should create and compute clinical context for active patient', () => {
    expect(component).toBeTruthy();
    expect(component.mobileTab()).toBe('attention');
    expect(component.patientNamesMap()['p1']).toBe('María González');
    expect(component.activePatientClinicalContext()?.lastEvolution).toEqual({
      dateLabel: '10/06/2026',
      painScale: 6,
      mobilityLevel: 'Moderada',
    });
  });

  it('should handle selecting occupied vs free beds', () => {
    component.onSelectBed('camilla-2');
    expect(component.preferredFreeBedId()).toBe('camilla-2');
    expect(component.mobileTab()).toBe('queue');

    component.onSelectBed('camilla-1');
    expect(component.preferredFreeBedId()).toBeNull();
    expect(stationServiceMock['selectStation']).toHaveBeenCalledWith('camilla-1');
    expect(component.mobileTab()).toBe('attention');
  });

  it('should add manual therapy directly and open timer dialog for timed therapy', () => {
    component.onToggleTherapy(MANUAL_OPTION);
    expect(stationServiceMock['addTherapy']).toHaveBeenCalledWith(
      'p1',
      MANUAL_OPTION,
      expect.objectContaining({ zone: 'Hombro Der.' }),
    );

    component.onToggleTherapy(TIMER_OPTION);
    expect(dialogOpenMock).toHaveBeenCalledTimes(1);

    dialogClosed$.next({
      confirmed: true,
      zone: 'Hombro Der.',
      parameters: '15 min',
      paramValues: {},
      extraNote: '',
      enableTimer: true,
      durationMinutes: 15,
    });
    expect(stationServiceMock['addTherapy']).toHaveBeenCalledWith(
      'p1',
      TIMER_OPTION,
      expect.objectContaining({ zone: 'Hombro Der.' }),
    );
    expect(timerServiceMock['startTimer']).toHaveBeenCalledTimes(1);
  });

  it('should assign patient, finalize session, and navigate to patient profile', async () => {
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await component.onAssignPatient({ appointmentId: 'a2', stationId: 'camilla-2' });
    expect(stationServiceMock['assignAppointmentToStation']).toHaveBeenCalledWith('a2', 'camilla-2');
    expect(component.mobileTab()).toBe('attention');

    await component.onFinalizeSession();
    expect(stationServiceMock['finalizeActiveSession']).toHaveBeenCalledTimes(1);

    component.onViewPatient('p1');
    expect(selectedPatientIdSig()).toBe('p1');
    expect(navSpy).toHaveBeenCalledWith(['/pacientes']);
  });
});
