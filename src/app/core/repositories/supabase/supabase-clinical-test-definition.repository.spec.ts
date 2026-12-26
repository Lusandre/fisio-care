import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateClinicalTestDefinitionDto } from '../clinical-test-definition.repository';
import { SupabaseClinicalTestDefinitionRepository } from './supabase-clinical-test-definition.repository';
import { SupabaseClientService } from './supabase-client.service';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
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
    insert: vi.fn(),
    upsert: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'upsert', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseClinicalTestDefinitionRepository', () => {
  let repository: SupabaseClinicalTestDefinitionRepository;
  let fromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseClinicalTestDefinitionRepository,
        {
          provide: SupabaseClientService,
          useValue: { client: { from: fromMock } },
        },
      ],
    });

    repository = TestBed.inject(SupabaseClinicalTestDefinitionRepository);
  });

  describe('loadAll', () => {
    it('loads definitions ordered by sort_order and label asc and maps snake_case rows', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'def-1',
            test_key: 'hombro_neer',
            region: 'hombro',
            category: 'Espacio Subacromial',
            label: 'Impingement Neer',
            kind: 'binary',
            supports_laterality: true,
            config: null,
            sort_order: '3',
            is_active: true,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const defs = await repository.loadAll();

      expect(fromMock).toHaveBeenCalledWith('clinical_test_definitions');
      expect(builder.select).toHaveBeenCalledWith(
        'id, test_key, region, category, label, kind, supports_laterality, config, sort_order, is_active',
      );
      expect(builder.order).toHaveBeenNthCalledWith(1, 'sort_order', { ascending: true });
      expect(builder.order).toHaveBeenNthCalledWith(2, 'label', { ascending: true });
      expect(defs).toEqual([
        {
          id: 'def-1',
          testKey: 'hombro_neer',
          region: 'hombro',
          category: 'Espacio Subacromial',
          label: 'Impingement Neer',
          kind: 'binary',
          supportsLaterality: true,
          config: {},
          sortOrder: 3,
          isActive: true,
        },
      ]);
    });

    it('propagates loadAll errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Load definitions error' } }));

      await expect(repository.loadAll()).rejects.toThrow('Load definitions error');
    });
  });

  describe('seedDefaults', () => {
    it('returns empty array without DB calls when items is empty', async () => {
      const result = await repository.seedDefaults([]);

      expect(result).toEqual([]);
      expect(fromMock).not.toHaveBeenCalled();
    });

    it('upserts snake_case definitions with onConflict test_key and reloads all', async () => {
      const dto: CreateClinicalTestDefinitionDto = {
        testKey: 'lumbar_schober',
        region: 'lumbar',
        category: 'Movilidad Lumbar',
        label: 'Test de Schober',
        kind: 'metric',
        supportsLaterality: false,
        config: { unit: 'cm', placeholder: '4.5' },
        sortOrder: 10,
      };

      const upsertBuilder = createQueryBuilder({ data: null, error: null });
      const loadBuilder = createQueryBuilder({
        data: [
          {
            id: 'def-10',
            test_key: dto.testKey,
            region: dto.region,
            category: dto.category,
            label: dto.label,
            kind: dto.kind,
            supports_laterality: dto.supportsLaterality,
            config: dto.config,
            sort_order: dto.sortOrder,
            is_active: true,
          },
        ],
      });

      fromMock.mockReturnValueOnce(upsertBuilder).mockReturnValueOnce(loadBuilder);

      const seeded = await repository.seedDefaults([dto]);

      expect(upsertBuilder.upsert).toHaveBeenCalledWith(
        [
          {
            test_key: 'lumbar_schober',
            region: 'lumbar',
            category: 'Movilidad Lumbar',
            label: 'Test de Schober',
            kind: 'metric',
            supports_laterality: false,
            config: { unit: 'cm', placeholder: '4.5' },
            sort_order: 10,
            is_active: true,
          },
        ],
        { onConflict: 'test_key', ignoreDuplicates: true },
      );
      expect(seeded).toHaveLength(1);
      expect(seeded[0].testKey).toBe('lumbar_schober');
      expect(seeded[0].config).toEqual({ unit: 'cm', placeholder: '4.5' });
    });

    it('propagates upsert error', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Seed failed' } }));

      await expect(
        repository.seedDefaults([
          {
            testKey: 'k1',
            region: 'hombro',
            category: 'Cat',
            label: 'Test',
            kind: 'binary',
            supportsLaterality: true,
            config: {},
            sortOrder: 1,
          },
        ]),
      ).rejects.toThrow('Seed failed');
    });
  });

  describe('createDefinition', () => {
    it('inserts snake_case definition and maps returned row', async () => {
      const dto: CreateClinicalTestDefinitionDto = {
        testKey: 'neuro_ashworth',
        region: 'neuro',
        category: 'Tono y Espasticidad',
        label: 'Escala de Ashworth',
        kind: 'scale',
        supportsLaterality: true,
        config: { options: ['0', '1', '2'] },
        sortOrder: 42,
      };

      const builder = createQueryBuilder({
        data: {
          id: 'def-42',
          test_key: dto.testKey,
          region: dto.region,
          category: dto.category,
          label: dto.label,
          kind: dto.kind,
          supports_laterality: dto.supportsLaterality,
          config: dto.config,
          sort_order: dto.sortOrder,
          is_active: true,
        },
      });
      fromMock.mockReturnValue(builder);

      const created = await repository.createDefinition(dto);

      expect(builder.insert).toHaveBeenCalledWith({
        test_key: 'neuro_ashworth',
        region: 'neuro',
        category: 'Tono y Espasticidad',
        label: 'Escala de Ashworth',
        kind: 'scale',
        supports_laterality: true,
        config: { options: ['0', '1', '2'] },
        sort_order: 42,
        is_active: true,
      });
      expect(builder.single).toHaveBeenCalledTimes(1);
      expect(created.id).toBe('def-42');
      expect(created.supportsLaterality).toBe(true);
      expect(created.sortOrder).toBe(42);
    });

    it('throws fallback message when data is null', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));

      await expect(
        repository.createDefinition({
          testKey: 'k2',
          region: 'rodilla',
          category: 'Cat',
          label: 'Lachman',
          kind: 'binary',
          supportsLaterality: true,
          config: {},
          sortOrder: 1,
        }),
      ).rejects.toThrow('No se pudo guardar la definición de prueba.');
    });
  });
});
