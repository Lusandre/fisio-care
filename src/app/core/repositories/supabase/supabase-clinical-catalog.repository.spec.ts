import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClinicalCatalogRepository } from './supabase-clinical-catalog.repository';
import { SupabaseClientService } from './supabase-client.service';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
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
    update: vi.fn(),
    upsert: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'update', 'upsert', 'eq', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseClinicalCatalogRepository', () => {
  let repository: SupabaseClinicalCatalogRepository;
  let fromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseClinicalCatalogRepository,
        {
          provide: SupabaseClientService,
          useValue: { client: { from: fromMock } },
        },
      ],
    });

    repository = TestBed.inject(SupabaseClinicalCatalogRepository);
  });

  describe('loadAll', () => {
    it('loads clinical_catalogs ordered by is_frequent desc then label asc and maps snake_case rows', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'cat-1',
            category: 'agravante',
            label: 'Bipedestación prolongada',
            is_frequent: true,
            is_active: true,
          },
          {
            id: 'cat-2',
            category: 'mitigante',
            label: 'Reposo relativo',
            is_frequent: false,
            is_active: false,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const items = await repository.loadAll();

      expect(fromMock).toHaveBeenCalledWith('clinical_catalogs');
      expect(builder.select).toHaveBeenCalledWith('id, category, label, is_frequent, is_active');
      expect(builder.order).toHaveBeenNthCalledWith(1, 'is_frequent', { ascending: false });
      expect(builder.order).toHaveBeenNthCalledWith(2, 'label', { ascending: true });
      expect(items).toEqual([
        {
          id: 'cat-1',
          category: 'agravante',
          label: 'Bipedestación prolongada',
          isFrequent: true,
          isActive: true,
        },
        {
          id: 'cat-2',
          category: 'mitigante',
          label: 'Reposo relativo',
          isFrequent: false,
          isActive: false,
        },
      ]);
    });

    it('throws when loadAll fails', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Catalog read error' } }));

      await expect(repository.loadAll()).rejects.toThrow('Catalog read error');
    });
  });

  describe('seedDefaults', () => {
    it('returns empty array without querying when items array is empty', async () => {
      const result = await repository.seedDefaults([]);

      expect(result).toEqual([]);
      expect(fromMock).not.toHaveBeenCalled();
    });

    it('upserts snake_case rows with conflict key and reloads all items', async () => {
      const upsertBuilder = createQueryBuilder({ data: null, error: null });
      const loadBuilder = createQueryBuilder({
        data: [
          {
            id: 'cat-10',
            category: 'antecedente',
            label: 'Hipertensión',
            is_frequent: true,
            is_active: true,
          },
        ],
      });

      fromMock.mockReturnValueOnce(upsertBuilder).mockReturnValueOnce(loadBuilder);

      const seeded = await repository.seedDefaults([
        {
          category: 'antecedente',
          label: 'Hipertensión',
          normalizedLabel: 'hipertension',
          isFrequent: true,
          isActive: true,
        },
      ]);

      expect(upsertBuilder.upsert).toHaveBeenCalledWith(
        [
          {
            category: 'antecedente',
            label: 'Hipertensión',
            normalized_label: 'hipertension',
            is_frequent: true,
            is_active: true,
          },
        ],
        { onConflict: 'category,normalized_label', ignoreDuplicates: true },
      );
      expect(seeded).toHaveLength(1);
      expect(seeded[0].id).toBe('cat-10');
    });

    it('propagates upsert error', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Upsert failed' } }));

      await expect(
        repository.seedDefaults([
          {
            category: 'antecedente',
            label: 'Diabetes',
            normalizedLabel: 'diabetes',
            isFrequent: false,
            isActive: true,
          },
        ]),
      ).rejects.toThrow('Upsert failed');
    });
  });

  describe('createItem', () => {
    it('inserts snake_case payload with is_active true and maps returned row', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'cat-20',
          category: 'palpacion',
          label: 'Contractura paravertebral',
          is_frequent: true,
          is_active: true,
        },
      });
      fromMock.mockReturnValue(builder);

      const created = await repository.createItem({
        category: 'palpacion',
        label: 'Contractura paravertebral',
        normalizedLabel: 'contractura paravertebral',
        isFrequent: true,
      });

      expect(builder.insert).toHaveBeenCalledWith({
        category: 'palpacion',
        label: 'Contractura paravertebral',
        normalized_label: 'contractura paravertebral',
        is_frequent: true,
        is_active: true,
      });
      expect(builder.select).toHaveBeenCalledWith('id, category, label, is_frequent, is_active');
      expect(builder.single).toHaveBeenCalledTimes(1);
      expect(created).toEqual({
        id: 'cat-20',
        category: 'palpacion',
        label: 'Contractura paravertebral',
        isFrequent: true,
        isActive: true,
      });
    });

    it('throws fallback message when data is null without error', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));

      await expect(
        repository.createItem({
          category: 'palpacion',
          label: 'Test',
          normalizedLabel: 'test',
          isFrequent: false,
        }),
      ).rejects.toThrow('No se pudo guardar el término en el catálogo.');
    });
  });

  describe('updateItem', () => {
    it('sends only defined patch fields mapped to snake_case plus updated_at', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'cat-20',
          category: 'palpacion',
          label: 'Nuevo nombre',
          is_frequent: false,
          is_active: false,
        },
      });
      fromMock.mockReturnValue(builder);

      const updated = await repository.updateItem('cat-20', {
        label: 'Nuevo nombre',
        normalizedLabel: 'nuevo nombre',
        isFrequent: false,
        isActive: false,
      });

      expect(builder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          label: 'Nuevo nombre',
          normalized_label: 'nuevo nombre',
          is_frequent: false,
          is_active: false,
          updated_at: expect.any(String),
        }),
      );
      expect(builder.eq).toHaveBeenCalledWith('id', 'cat-20');
      expect(updated.isActive).toBe(false);
      expect(updated.isFrequent).toBe(false);
    });

    it('omits undefined fields from update payload', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'cat-20',
          category: 'palpacion',
          label: 'Original',
          is_frequent: true,
          is_active: true,
        },
      });
      fromMock.mockReturnValue(builder);

      await repository.updateItem('cat-20', { isFrequent: true });

      const updateArg = builder.update.mock.calls[0][0] as Record<string, unknown>;
      expect(updateArg['is_frequent']).toBe(true);
      expect('label' in updateArg).toBe(false);
      expect('normalized_label' in updateArg).toBe(false);
      expect('is_active' in updateArg).toBe(false);
    });

    it('propagates update errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Update failed' } }));

      await expect(repository.updateItem('cat-20', { isActive: false })).rejects.toThrow(
        'Update failed',
      );
    });
  });
});
