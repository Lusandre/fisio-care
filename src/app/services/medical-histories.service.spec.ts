import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import {
  MEDICAL_HISTORY_REPOSITORY,
  MedicalHistoryRepository,
} from '../core/repositories/medical-history.repository';
import { InitialEvaluationRecord } from '../features/initial-evaluation/initial-evaluation.models';
import { ClinicStateService } from './clinic-state.service';
import { MedicalHistoriesService } from './medical-histories.service';

function makeHistory(
  overrides: Partial<InitialEvaluationRecord> = {},
): InitialEvaluationRecord {
  return {
    historyKind: 'general',
    historyNumber: 'HIST-2026-001',
    admissionDate: '2026-12-20',
    fullName: 'María Alejandra González',
    cedulaPrefix: 'V-',
    cedulaNumber: '19.482.310',
    birthDate: '1991-03-14',
    age: 35,
    dominantHand: 'Diestro',
    occupation: 'Contadora',
    mobilePhone: '+58 414 555 1284',
    homePhone: '',
    address: 'Urb. El Rosal',
    email: 'maria@example.com',
    referredBy: 'Particular',
    medicalDiagnosis: 'Post-operatorio LCA',
    personalHistoryTags: [],
    personalHistoryNotes: '',
    pharmacologicalTags: [],
    pharmacologicalNotes: '',
    anamnesis: 'Dolor en rodilla derecha tras lesión deportiva.',
    affectedZones: ['Rodilla Der.'],
    evaIntensity: 5,
    painTypes: ['Sordo'],
    painDepth: 'Profundo',
    painPhase: 'Aguda',
    anomalousSensations: [],
    painBehaviorTags: ['PM'],
    painBehaviorNotes: '',
    interruptsSleep: false,
    sleepNotes: '',
    aggravatingFactors: ['Marcha'],
    aggravatingNotes: '',
    mitigatingFactors: ['Reposo'],
    mitigatingNotes: '',
    functionalLimitations: ['Caminar'],
    functionalLimitationsNotes: '',
    paraclinicalTags: [],
    paraclinicalNotes: '',
    gaitPostureTags: [],
    gaitPostureNotes: '',
    amaMeasurements: [],
    palpationNotes: '',
    specialTests: [],
    neurologicalTags: [],
    neurologicalNotes: '',
    functionalDiagnosis: 'Limitación funcional de rodilla.',
    suggestedTherapies: ['Electroterapia'],
    recommendedSessions: 10,
    ...overrides,
  };
}

describe('MedicalHistoriesService', () => {
  let service: MedicalHistoriesService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let upsertPatientFromHistorySpy: ReturnType<typeof vi.fn>;
  let repoMock: {
    loadAll: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<{ id: string } | null>(null);
    upsertPatientFromHistorySpy = vi.fn();
    repoMock = {
      loadAll: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockImplementation(async (rec: InitialEvaluationRecord) => rec),
    };

    TestBed.configureTestingModule({
      providers: [
        MedicalHistoriesService,
        {
          provide: MEDICAL_HISTORY_REPOSITORY,
          useValue: repoMock as unknown as MedicalHistoryRepository,
        },
        {
          provide: AuthService,
          useValue: { user: userSignal },
        },
        {
          provide: ClinicStateService,
          useValue: { upsertPatientFromHistory: upsertPatientFromHistorySpy },
        },
      ],
    });

    service = TestBed.inject(MedicalHistoriesService);
  });

  it('refreshes histories from repository and resets loading flag on success or failure', async () => {
    const h1 = makeHistory({ historyNumber: 'HIST-2026-005' });
    repoMock.loadAll.mockResolvedValueOnce([h1]);

    await service.refreshFromRepository();
    expect(service.histories()).toEqual([h1]);
    expect(service.loading()).toBe(false);

    repoMock.loadAll.mockRejectedValueOnce(new Error('DB error'));
    await service.refreshFromRepository();
    expect(service.loading()).toBe(false);
  });

  it('generates sequential history numbers separately for general (HIST) and shoulder (HOMB)', async () => {
    const year = new Date().getFullYear();
    expect(service.getNextHistoryNumber('general')).toBe(`HIST-${year}-001`);
    expect(service.getNextHistoryNumber('hombro')).toBe(`HOMB-${year}-001`);

    repoMock.loadAll.mockResolvedValueOnce([
      makeHistory({ historyNumber: `HIST-${year}-004` }),
      makeHistory({ historyKind: 'hombro', historyNumber: `HOMB-${year}-012` }),
    ]);
    await service.refreshFromRepository();

    expect(service.getNextHistoryNumber('general')).toBe(`HIST-${year}-005`);
    expect(service.getNextHistoryNumber('hombro')).toBe(`HOMB-${year}-013`);
  });

  it('finds histories by normalized cedula and case-insensitive history number', async () => {
    const h1 = makeHistory({
      historyNumber: 'HIST-2026-001',
      cedulaPrefix: 'V-',
      cedulaNumber: '19.482.310',
    });
    const h2 = makeHistory({
      historyNumber: 'HIST-2026-002',
      cedulaPrefix: 'E-',
      cedulaNumber: '82.100.200',
    });
    repoMock.loadAll.mockResolvedValueOnce([h1, h2]);
    await service.refreshFromRepository();

    expect(service.getHistoriesByCedula('v-19482310')).toEqual([h1]);
    expect(service.getHistoriesByCedula('  V-19.482.310  ')).toEqual([h1]);
    expect(service.getHistoriesByCedula('')).toEqual([]);

    expect(service.getHistoryByNumber('hist-2026-002')).toEqual(h2);
    expect(service.getHistoryByNumber('HIST-9999-999')).toBeUndefined();
  });

  it('upserts a history via repository, updates state, and syncs patient to ClinicStateService', async () => {
    const record = makeHistory({
      historyNumber: 'HIST-2026-010',
      fullName: 'Carlos Pérez',
      anamnesis: 'A'.repeat(200),
    });

    const saved = await service.upsertHistory(record);
    expect(saved.historyNumber).toBe('HIST-2026-010');
    expect(repoMock.upsert).toHaveBeenCalledWith(record);
    expect(service.histories().length).toBe(1);
    expect(upsertPatientFromHistorySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Carlos Pérez',
        cedula: 'V-19.482.310',
        mainSymptom: 'A'.repeat(140),
      }),
    );

    // Updating existing history replaces in place without duplicating
    const edited = { ...record, medicalDiagnosis: 'Diagnóstico actualizado' };
    await service.upsertHistory(edited);
    expect(service.histories().length).toBe(1);
    expect(service.getHistoryByNumber('HIST-2026-010')?.medicalDiagnosis).toBe(
      'Diagnóstico actualizado',
    );
  });

  it('restores seed demo histories on resetDemoHistories', () => {
    service.resetDemoHistories();
    expect(service.histories().length).toBe(3);
    expect(service.getHistoryByNumber('HIST-2026-001')).toBeDefined();
  });
});
