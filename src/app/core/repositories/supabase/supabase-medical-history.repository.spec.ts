import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InitialEvaluationRecord } from '../../../features/initial-evaluation/initial-evaluation.models';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseMedicalHistoryRepository } from './supabase-medical-history.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  then: (
    onFulfilled: (value: QueryResult) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
}

function createQueryBuilder(result: QueryResult): MockQueryBuilder {
  const resolved: QueryResult = {
    data: result.data ?? null,
    error: result.error ?? null,
  };
  const builder: MockQueryBuilder = {
    select: vi.fn(),
    upsert: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'upsert', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

function createBaseRecord(
  overrides: Partial<InitialEvaluationRecord> = {},
): InitialEvaluationRecord {
  return {
    historyNumber: '  HC-2026-001  ',
    admissionDate: '2026-12-20',
    fullName: '  Ana Gómez  ',
    cedulaPrefix: 'V-',
    cedulaNumber: '18.234.567',
    birthDate: '1992-04-10',
    age: 34,
    dominantHand: 'Diestro',
    occupation: 'Ingeniera',
    mobilePhone: '04141234567',
    address: 'Lechería',
    email: 'ana@example.com',
    referredBy: 'Dr. López',
    medicalDiagnosis: 'Lumbalgia',
    personalHistoryTags: [],
    personalHistoryNotes: '',
    pharmacologicalTags: [],
    pharmacologicalNotes: '',
    anamnesis: 'Dolor lumbar',
    affectedZones: ['Lumbar'],
    evaIntensity: 6,
    painTypes: ['Sordo'],
    painDepth: 'Profundo',
    painPhase: 'Aguda',
    anomalousSensations: [],
    painBehaviorTags: [],
    painBehaviorNotes: '',
    interruptsSleep: false,
    sleepNotes: '',
    aggravatingFactors: [],
    mitigatingFactors: [],
    functionalLimitations: [],
    paraclinicalTags: [],
    paraclinicalNotes: '',
    gaitPostureTags: [],
    gaitPostureNotes: '',
    amaMeasurements: [],
    palpationNotes: '',
    specialTests: [],
    neurologicalTags: [],
    neurologicalNotes: '',
    functionalDiagnosis: 'Disfunción lumbar',
    suggestedTherapies: ['Terapia Manual'],
    recommendedSessions: 10,
    ...overrides,
  };
}

describe('SupabaseMedicalHistoryRepository', () => {
  let repository: SupabaseMedicalHistoryRepository;
  let fromMock: ReturnType<typeof vi.fn>;
  let getUserMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();
    getUserMock = vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } });

    TestBed.configureTestingModule({
      providers: [
        SupabaseMedicalHistoryRepository,
        {
          provide: SupabaseClientService,
          useValue: {
            client: {
              from: fromMock,
              auth: { getUser: getUserMock },
            },
          },
        },
      ],
    });

    repository = TestBed.inject(SupabaseMedicalHistoryRepository);
  });

  describe('loadAll', () => {
    it('loads medical_histories ordered by updated_at desc and merges row columns over record_data', async () => {
      const recordData = createBaseRecord({
        historyNumber: 'HC-OLD',
        historyKind: 'general',
        status: 'en_progreso',
        lastCompletedStep: 2,
      });

      const builder = createQueryBuilder({
        data: [
          {
            history_number: 'HC-2026-001',
            history_kind: 'hombro',
            status: 'completada',
            last_completed_step: 5,
            record_data: recordData,
            updated_at: '2026-12-20T12:00:00.000Z',
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const result = await repository.loadAll();

      expect(fromMock).toHaveBeenCalledWith('medical_histories');
      expect(builder.select).toHaveBeenCalledWith(
        'history_number, history_kind, status, last_completed_step, record_data, updated_at',
      );
      expect(builder.order).toHaveBeenCalledWith('updated_at', { ascending: false });
      expect(result).toHaveLength(1);
      expect(result[0].historyNumber).toBe('HC-2026-001');
      expect(result[0].historyKind).toBe('hombro');
      expect(result[0].status).toBe('completada');
      expect(result[0].lastCompletedStep).toBe(5);
      expect(result[0].fullName).toBe('  Ana Gómez  ');
    });

    it('propagates loadAll errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'History fetch error' } }));

      await expect(repository.loadAll()).rejects.toThrow('History fetch error');
    });
  });

  describe('upsert', () => {
    it('normalizes cedula, trims fields, clamps step to 1..5, attaches updated_by, and upserts on history_number', async () => {
      const record = createBaseRecord({
        historyKind: undefined,
        status: undefined,
        lastCompletedStep: 99,
      });

      const returnedRow = {
        history_number: 'HC-2026-001',
        history_kind: 'general',
        status: 'completada',
        last_completed_step: 5,
        record_data: {
          ...record,
          historyKind: 'general',
          status: 'completada',
          lastCompletedStep: 5,
        },
      };
      const builder = createQueryBuilder({ data: returnedRow });
      fromMock.mockReturnValue(builder);

      const saved = await repository.upsert(record);

      expect(getUserMock).toHaveBeenCalledTimes(1);
      expect(builder.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          history_number: 'HC-2026-001',
          history_kind: 'general',
          cedula_normalized: 'V-18234567',
          full_name: 'Ana Gómez',
          admission_date: '2026-12-20',
          status: 'completada',
          last_completed_step: 5,
          updated_by: 'user-1',
          updated_at: expect.any(String),
          record_data: expect.objectContaining({
            historyKind: 'general',
            status: 'completada',
            lastCompletedStep: 5,
          }),
        }),
        { onConflict: 'history_number' },
      );
      expect(builder.select).toHaveBeenCalledWith(
        'history_number, history_kind, status, last_completed_step, record_data',
      );
      expect(builder.single).toHaveBeenCalledTimes(1);
      expect(saved.historyNumber).toBe('HC-2026-001');
      expect(saved.lastCompletedStep).toBe(5);
    });

    it('clamps lastCompletedStep below 1 to 1 and supports null authenticated user', async () => {
      getUserMock.mockResolvedValue({ data: { user: null } });
      const record = createBaseRecord({
        historyKind: 'hombro',
        status: 'en_progreso',
        lastCompletedStep: 0,
      });

      const builder = createQueryBuilder({
        data: {
          history_number: 'HC-2026-001',
          history_kind: 'hombro',
          status: 'en_progreso',
          last_completed_step: 1,
          record_data: { ...record, lastCompletedStep: 1 },
        },
      });
      fromMock.mockReturnValue(builder);

      const saved = await repository.upsert(record);

      const upsertPayload = builder.upsert.mock.calls[0][0] as Record<string, unknown>;
      expect(upsertPayload['last_completed_step']).toBe(1);
      expect(upsertPayload['updated_by']).toBeNull();
      expect(saved.lastCompletedStep).toBe(1);
    });

    it('throws fallback message when data is null and no error returned', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));

      await expect(repository.upsert(createBaseRecord())).rejects.toThrow(
        'No se pudo guardar la historia clínica en la base de datos.',
      );
    });

    it('propagates Supabase upsert error message', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'RLS violation' } }));

      await expect(repository.upsert(createBaseRecord())).rejects.toThrow('RLS violation');
    });
  });
});
