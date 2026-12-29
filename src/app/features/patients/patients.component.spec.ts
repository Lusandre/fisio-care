import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import {
  Patient,
  PatientTreatmentBalance,
  SessionEvolution,
  Therapist,
} from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { PatientDocumentsService } from '../../services/patient-documents.service';
import { InitialEvaluationRecord } from '../initial-evaluation/initial-evaluation.models';
import { PatientsComponent } from './patients.component';

function buildPatient(overrides: Partial<Patient> = {}): Patient {
  return {
    id: 'p1',
    profileStatus: 'complete',
    fullName: 'María González',
    cedula: 'V-14.222.333',
    phone: '04141234567',
    activePackage: null,
    clinicalAssessment: {
      weightKg: 65,
      heightCm: 165,
      origin: 'Particular',
      medicalDiagnosis: 'Lumbalgia',
      mainSymptom: 'Dolor lumbar',
      affectedZones: [],
      updatedAt: '2026-06-01',
    },
    ...overrides,
  };
}

function buildBalance(overrides: Partial<PatientTreatmentBalance> = {}): PatientTreatmentBalance {
  return {
    sessionsPaid: 5,
    sessionsUsed: 2,
    sessionsBalance: 3,
    extras: [],
    hasPositiveBalance: true,
    ...overrides,
  };
}

describe('PatientsComponent', () => {
  let fixture: ComponentFixture<PatientsComponent>;
  let component: PatientsComponent;
  let patientsSig: ReturnType<typeof signal<Patient[]>>;
  let selectedPatientIdSig: ReturnType<typeof signal<string>>;
  let evolutionsSig: ReturnType<typeof signal<SessionEvolution[]>>;
  let historiesSig: ReturnType<typeof signal<InitialEvaluationRecord[]>>;
  let balancesByPatient: Record<string, PatientTreatmentBalance>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;

  const p1 = buildPatient({ id: 'p1', fullName: 'María González', cedula: 'V-14.222.333' });
  const p2 = buildPatient({
    id: 'p2',
    fullName: 'Carlos Pérez',
    cedula: 'V-20.111.222',
    profileStatus: 'quick',
  });

  beforeEach(async () => {
    patientsSig = signal<Patient[]>([p1, p2]);
    selectedPatientIdSig = signal<string>('p1');
    evolutionsSig = signal<SessionEvolution[]>([
      {
        id: 'ev1',
        patientId: 'p1',
        therapistId: 't1',
        date: '2026-06-01',
        painScale: 7,
        mobilityLevel: 'Moderada',
        mobilityNotes: '',
        clinicalNotes: 'Primera sesión',
        homeRoutine: [],
      },
      {
        id: 'ev2',
        patientId: 'p1',
        therapistId: 't1',
        date: '2026-06-08',
        painScale: 4,
        mobilityLevel: 'Funcional',
        mobilityNotes: '',
        clinicalNotes: 'Mejoría notable',
        homeRoutine: [],
      },
    ]);
    historiesSig = signal<InitialEvaluationRecord[]>([]);
    balancesByPatient = {
      p1: buildBalance({ sessionsBalance: 3 }),
      p2: buildBalance({ sessionsPaid: 0, sessionsUsed: 1, sessionsBalance: -1, hasPositiveBalance: false }),
    };
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: new Subject().asObservable() });

    await TestBed.configureTestingModule({
      imports: [PatientsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ClinicStateService,
          useValue: {
            patients: patientsSig,
            evolutions: evolutionsSig,
            selectedPatientId: selectedPatientIdSig,
            loading: signal(false),
            todayIso: '2026-06-15',
            getPatientById: (id: string) => patientsSig().find((p) => p.id === id),
            getTherapistById: (id: string): Therapist | undefined =>
              id === 't1'
                ? { id: 't1', fullName: 'Lcda. Ana', specialty: 'Fisio', avatarInitials: 'LA' }
                : undefined,
            getPatientBalance: (id?: string) =>
              (id && balancesByPatient[id]) || buildBalance({ sessionsBalance: 0, hasPositiveBalance: false }),
            buildWhatsAppUrl: (phone: string, msg: string) =>
              `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
          },
        },
        {
          provide: MedicalHistoriesService,
          useValue: {
            histories: historiesSig,
            getHistoriesByCedula: () => [],
            getNextHistoryNumber: () => 'HIST-2026-010',
            getHistoryByNumber: () => undefined,
          },
        },
        {
          provide: PatientDocumentsService,
          useValue: {
            loadingPatientId: signal<string | null>(null),
            deletingId: signal<string | null>(null),
            errorMessage: signal<string | null>(null),
            getDocumentsForPatient: () => [],
            loadForPatient: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: AuthService,
          useValue: {
            role: signal<StaffRole | null>('admin'),
            hasAnyRole: vi.fn(() => true),
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should create and compute filter counts accurately', () => {
    const internal = component as unknown as {
      filterCounts: () => { all: number; pending: number; noHistory: number; quickProfile: number };
      selectedPatient: () => Patient | null;
    };

    expect(component).toBeTruthy();
    expect(internal.filterCounts()).toEqual({
      all: 2,
      active: 2,
      discharged: 0,
      inactive30d: 0,
      pending: 1,
      noHistory: 2,
      quickProfile: 1,
    });
    expect(internal.selectedPatient()?.id).toBe('p1');
  });

  it('should filter patients by searchQuery and quickFilter', () => {
    const internal = component as unknown as {
      searchQuery: { set: (v: string) => void };
      quickFilter: { set: (v: 'all' | 'pending' | 'no_history' | 'quick_profile') => void };
      filteredPatientItems: () => { patient: Patient }[];
      clearFilters: () => void;
    };

    internal.searchQuery.set('20111');
    expect(internal.filteredPatientItems().map((i) => i.patient.id)).toEqual(['p2']);

    internal.clearFilters();
    expect(internal.filteredPatientItems()).toHaveLength(2);

    internal.quickFilter.set('pending');
    expect(internal.filteredPatientItems().map((i) => i.patient.id)).toEqual(['p2']);

    internal.quickFilter.set('quick_profile');
    expect(internal.filteredPatientItems().map((i) => i.patient.id)).toEqual(['p2']);
  });

  it('should compute evolution timeline items in descending order and treatment weeks', () => {
    const internal = component as unknown as {
      evolutionTimelineItems: () => { sessionNumber: number; therapistName: string }[];
      treatmentWeeks: () => number;
    };

    const items = internal.evolutionTimelineItems();
    expect(items).toHaveLength(2);
    expect(items[0].sessionNumber).toBe(2);
    expect(items[0].therapistName).toBe('Lcda. Ana');
    expect(internal.treatmentWeeks()).toBe(3);
  });

  it('should open edit and AI export dialogs and switch view modes for history creation', () => {
    const internal = component as unknown as {
      openEditPatient: (p: Patient) => void;
      openAiExportDialog: (p: Patient) => void;
      openCreateHistoryForPatient: (p: Patient) => void;
      closeWizard: () => void;
      viewMode: () => string;
    };

    internal.openEditPatient(p1);
    internal.openAiExportDialog(p1);
    expect(dialogOpenMock).toHaveBeenCalledTimes(2);

    internal.openCreateHistoryForPatient(p1);
    expect(internal.viewMode()).toBe('create');

    internal.closeWizard();
    expect(internal.viewMode()).toBe('detail');
  });

  it('should show and auto-dismiss feedback message', () => {
    vi.useFakeTimers();
    const internal = component as unknown as {
      showFeedback: (msg: string) => void;
      feedbackMessage: () => string | null;
      dismissFeedback: () => void;
    };

    internal.showFeedback('Guardado');
    expect(internal.feedbackMessage()).toBe('Guardado');

    vi.advanceTimersByTime(6100);
    expect(internal.feedbackMessage()).toBeNull();
  });
});
