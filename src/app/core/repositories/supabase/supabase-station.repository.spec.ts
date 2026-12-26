import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionAlreadyFinalizedError } from '../station.repository';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseStationRepository } from './supabase-station.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string; code?: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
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
    insert: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'update', 'eq', 'in', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseStationRepository', () => {
  let repository: SupabaseStationRepository;
  let fromMock: ReturnType<typeof vi.fn>;
  let rpcMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();
    rpcMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseStationRepository,
        {
          provide: SupabaseClientService,
          useValue: {
            client: {
              from: fromMock,
              rpc: rpcMock,
            },
          },
        },
      ],
    });

    repository = TestBed.inject(SupabaseStationRepository);
  });

  describe('loadStations', () => {
    it('loads stations ordered by id, hydrates deduplicated therapist names from profiles, and parses startedAtMs', async () => {
      const startedIso = '2026-12-20T14:30:00.000Z';
      const stationsBuilder = createQueryBuilder({
        data: [
          {
            id: 'camilla-1',
            name: 'Camilla 1',
            short_label: 'C1',
            status: 'Ocupada',
            patient_id: 'pat-1',
            appointment_id: 'apt-1',
            therapist_id: 'ther-1',
            started_at: startedIso,
          },
          {
            id: 'camilla-2',
            name: 'Camilla 2',
            short_label: 'C2',
            status: 'Ocupada',
            patient_id: 'pat-2',
            appointment_id: null,
            therapist_id: 'ther-1',
            started_at: 'invalid-date',
          },
          {
            id: 'camilla-3',
            name: 'Camilla 3',
            short_label: 'C3',
            status: 'Libre',
            patient_id: null,
            appointment_id: null,
            therapist_id: null,
            started_at: null,
          },
        ],
      });

      const profilesBuilder = createQueryBuilder({
        data: [{ id: 'ther-1', full_name: 'Lcda. Yudleydis' }],
      });

      fromMock.mockReturnValueOnce(stationsBuilder).mockReturnValueOnce(profilesBuilder);

      const stations = await repository.loadStations();

      expect(fromMock).toHaveBeenNthCalledWith(1, 'stations');
      expect(stationsBuilder.order).toHaveBeenCalledWith('id');
      expect(fromMock).toHaveBeenNthCalledWith(2, 'profiles');
      expect(profilesBuilder.in).toHaveBeenCalledWith('id', ['ther-1']);

      expect(stations).toEqual([
        {
          id: 'camilla-1',
          name: 'Camilla 1',
          shortLabel: 'C1',
          status: 'Ocupada',
          patientId: 'pat-1',
          appointmentId: 'apt-1',
          therapistId: 'ther-1',
          therapistName: 'Lcda. Yudleydis',
          startedAtMs: Date.parse(startedIso),
        },
        {
          id: 'camilla-2',
          name: 'Camilla 2',
          shortLabel: 'C2',
          status: 'Ocupada',
          patientId: 'pat-2',
          appointmentId: null,
          therapistId: 'ther-1',
          therapistName: 'Lcda. Yudleydis',
          startedAtMs: null,
        },
        {
          id: 'camilla-3',
          name: 'Camilla 3',
          shortLabel: 'C3',
          status: 'Libre',
          patientId: null,
          appointmentId: null,
          therapistId: null,
          therapistName: null,
          startedAtMs: null,
        },
      ]);
    });

    it('skips querying profiles when all stations are unassigned', async () => {
      fromMock.mockReturnValue(
        createQueryBuilder({
          data: [
            {
              id: 'camilla-1',
              name: 'Camilla 1',
              short_label: 'C1',
              status: 'Libre',
              patient_id: null,
              appointment_id: null,
              therapist_id: null,
              started_at: null,
            },
          ],
        }),
      );

      const stations = await repository.loadStations();

      expect(fromMock).toHaveBeenCalledTimes(1);
      expect(stations[0].therapistName).toBeNull();
    });

    it('throws when loading stations fails', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Stations read error' } }));

      await expect(repository.loadStations()).rejects.toThrow('Stations read error');
    });
  });

  describe('assignStation & releaseStation', () => {
    it('assignStation updates station to Ocupada with snake_case columns', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.assignStation('camilla-2', {
        patientId: 'pat-5',
        appointmentId: 'apt-5',
        therapistId: 'ther-2',
      });

      expect(fromMock).toHaveBeenCalledWith('stations');
      expect(builder.update).toHaveBeenCalledWith({
        status: 'Ocupada',
        patient_id: 'pat-5',
        appointment_id: 'apt-5',
        therapist_id: 'ther-2',
        started_at: expect.any(String),
      });
      expect(builder.eq).toHaveBeenCalledWith('id', 'camilla-2');
    });

    it('releaseStation resets station to Libre and clears assignment columns', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.releaseStation('camilla-2');

      expect(builder.update).toHaveBeenCalledWith({
        status: 'Libre',
        patient_id: null,
        appointment_id: null,
        therapist_id: null,
        started_at: null,
      });
      expect(builder.eq).toHaveBeenCalledWith('id', 'camilla-2');
    });

    it('propagates releaseStation error', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Release failed' } }));

      await expect(repository.releaseStation('camilla-2')).rejects.toThrow('Release failed');
    });
  });

  describe('saveSessionEvolution', () => {
    it('inserts snake_case evolution row and defaults blank clinicalNotes', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.saveSessionEvolution({
        patientId: 'pat-1',
        therapistId: 'ther-1',
        painScale: 4,
        mobilityLevel: 'Funcional',
        clinicalNotes: '   ',
        appliedTherapies: [
          {
            optionId: 'tens',
            name: 'TENS',
            category: 'Agentes Físicos / Electroterapia',
            hasAdditionalCharge: false,
            zone: 'Lumbar',
            parameters: '15 min',
          },
        ],
      });

      expect(fromMock).toHaveBeenCalledWith('session_evolutions');
      expect(builder.insert).toHaveBeenCalledWith({
        appointment_id: null,
        patient_id: 'pat-1',
        therapist_id: 'ther-1',
        pain_scale: 4,
        mobility_level: 'Funcional',
        mobility_notes: '',
        clinical_notes: 'Sesión completada en sala.',
        applied_therapies: [
          {
            optionId: 'tens',
            name: 'TENS',
            category: 'Agentes Físicos / Electroterapia',
            hasAdditionalCharge: false,
            zone: 'Lumbar',
            parameters: '15 min',
          },
        ],
        home_routine: [],
      });
    });

    it('propagates insert error', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Evolution insert failed' } }));

      await expect(
        repository.saveSessionEvolution({
          patientId: 'pat-1',
          therapistId: 'ther-1',
          painScale: 3,
          mobilityLevel: 'Completa',
          clinicalNotes: 'Bien',
          appliedTherapies: [],
        }),
      ).rejects.toThrow('Evolution insert failed');
    });
  });

  describe('finalizeSessionAtomic', () => {
    it('invokes finalize_station_session_atomic RPC with snake_case params and maps response', async () => {
      rpcMock.mockResolvedValue({
        data: { evolution_id: 'evo-123', package_deducted: true },
        error: null,
      });

      const result = await repository.finalizeSessionAtomic({
        stationId: 'camilla-1',
        appointmentId: 'apt-9',
        patientId: 'pat-9',
        therapistId: 'ther-9',
        painScale: 5,
        mobilityLevel: 'Moderada',
        clinicalNotes: 'Mejoría progresiva',
        appliedTherapies: [],
      });

      expect(rpcMock).toHaveBeenCalledWith('finalize_station_session_atomic', {
        p_station_id: 'camilla-1',
        p_appointment_id: 'apt-9',
        p_patient_id: 'pat-9',
        p_therapist_id: 'ther-9',
        p_pain_scale: 5,
        p_mobility_level: 'Moderada',
        p_clinical_notes: 'Mejoría progresiva',
        p_applied_therapies: [],
      });
      expect(result).toEqual({
        evolutionId: 'evo-123',
        packageDeducted: true,
      });
    });

    it('throws SessionAlreadyFinalizedError on unique violation 23505', async () => {
      rpcMock.mockResolvedValue({
        data: null,
        error: { code: '23505', message: 'duplicate key' },
      });

      await expect(
        repository.finalizeSessionAtomic({
          stationId: 'camilla-1',
          patientId: 'pat-1',
          therapistId: 'ther-1',
          painScale: 2,
          mobilityLevel: 'Funcional',
          clinicalNotes: 'Nota',
          appliedTherapies: [],
        }),
      ).rejects.toThrow(SessionAlreadyFinalizedError);
    });

    it('throws SessionAlreadyFinalizedError when message contains SESSION_ALREADY_FINALIZED', async () => {
      rpcMock.mockResolvedValue({
        data: null,
        error: { message: 'SESSION_ALREADY_FINALIZED: duplicate' },
      });

      await expect(
        repository.finalizeSessionAtomic({
          stationId: 'camilla-1',
          patientId: 'pat-1',
          therapistId: 'ther-1',
          painScale: 2,
          mobilityLevel: 'Funcional',
          clinicalNotes: 'Nota',
          appliedTherapies: [],
        }),
      ).rejects.toThrow(SessionAlreadyFinalizedError);
    });

    it('throws generic Error on other RPC failures', async () => {
      rpcMock.mockResolvedValue({
        data: null,
        error: { message: 'Unexpected RPC failure' },
      });

      await expect(
        repository.finalizeSessionAtomic({
          stationId: 'camilla-1',
          patientId: 'pat-1',
          therapistId: 'ther-1',
          painScale: 2,
          mobilityLevel: 'Funcional',
          clinicalNotes: 'Nota',
          appliedTherapies: [],
        }),
      ).rejects.toThrow('Unexpected RPC failure');
    });
  });
});
