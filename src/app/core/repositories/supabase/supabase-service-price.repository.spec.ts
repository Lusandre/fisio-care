import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseServicePriceRepository } from './supabase-service-price.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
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
    delete: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseServicePriceRepository', () => {
  let repository: SupabaseServicePriceRepository;
  let fromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseServicePriceRepository,
        {
          provide: SupabaseClientService,
          useValue: { client: { from: fromMock } },
        },
      ],
    });

    repository = TestBed.inject(SupabaseServicePriceRepository);
  });

  describe('loadServicePrices', () => {
    it('loads service_prices ordered by sort_order and created_at asc and maps snake_case rows', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'sp-1',
            service_key: 'ondas-choque',
            name: 'Ondas de Choque',
            category: 'adicional',
            description: 'Aplicación focal',
            price_usd: '80.50',
            is_separate_from_conventional: true,
            is_system: true,
            is_active: true,
            sort_order: 2,
            updated_at: '2026-12-20T09:00:00.000Z',
          },
          {
            id: 'sp-2',
            service_key: null,
            name: 'Sesión básica',
            category: undefined,
            is_active: undefined,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const prices = await repository.loadServicePrices();

      expect(fromMock).toHaveBeenCalledWith('service_prices');
      expect(builder.order).toHaveBeenNthCalledWith(1, 'sort_order', { ascending: true });
      expect(builder.order).toHaveBeenNthCalledWith(2, 'created_at', { ascending: true });
      expect(prices[0]).toEqual({
        id: 'sp-1',
        serviceKey: 'ondas-choque',
        name: 'Ondas de Choque',
        category: 'adicional',
        description: 'Aplicación focal',
        priceUsd: 80.5,
        isSeparateFromConventional: true,
        isSystem: true,
        isActive: true,
        sortOrder: 2,
        updatedAt: '2026-12-20T09:00:00.000Z',
      });
      expect(prices[1].category).toBe('sesion');
      expect(prices[1].isActive).toBe(true);
      expect(prices[1].priceUsd).toBe(0);
    });

    it('propagates load errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Prices load error' } }));

      await expect(repository.loadServicePrices()).rejects.toThrow('Prices load error');
    });
  });

  describe('createServicePrice', () => {
    it('trims strings, normalizes priceUsd to 2 decimals, and sets is_system false and sort_order 100', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'sp-9',
          service_key: null,
          name: 'Punción Seca',
          category: 'adicional',
          description: 'Tratamiento miofascial',
          price_usd: 35.46,
          is_separate_from_conventional: true,
          is_system: false,
          is_active: true,
          sort_order: 100,
          updated_at: '2026-12-21T09:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const created = await repository.createServicePrice({
        name: '  Punción Seca  ',
        category: 'adicional',
        description: '  Tratamiento miofascial  ',
        priceUsd: 35.456,
        isSeparateFromConventional: true,
        isActive: true,
      });

      expect(builder.insert).toHaveBeenCalledWith({
        name: 'Punción Seca',
        category: 'adicional',
        description: 'Tratamiento miofascial',
        price_usd: 35.46,
        is_separate_from_conventional: true,
        is_system: false,
        is_active: true,
        sort_order: 100,
      });
      expect(created.id).toBe('sp-9');
      expect(created.priceUsd).toBe(35.46);
    });

    it('clamps negative or non-finite prices to 0', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'sp-10',
          service_key: null,
          name: 'Gratis',
          category: 'sesion',
          description: '',
          price_usd: 0,
          is_separate_from_conventional: false,
          is_system: false,
          is_active: true,
          sort_order: 100,
          updated_at: '2026-12-21T09:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      await repository.createServicePrice({
        name: 'Gratis',
        category: 'sesion',
        description: '',
        priceUsd: -50,
        isSeparateFromConventional: false,
        isActive: true,
      });

      expect(builder.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          price_usd: 0,
        }),
      );
    });
  });

  describe('updateServicePrice', () => {
    it('updates trimmed and normalized snake_case fields with updated_at by id', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'sp-1',
          service_key: 'ondas-choque',
          name: 'Ondas Actualizadas',
          category: 'adicional',
          description: 'Nueva desc',
          price_usd: 90,
          is_separate_from_conventional: true,
          is_system: true,
          is_active: false,
          sort_order: 2,
          updated_at: '2026-12-22T09:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const updated = await repository.updateServicePrice('sp-1', {
        name: '  Ondas Actualizadas ',
        category: 'adicional',
        description: ' Nueva desc ',
        priceUsd: 90,
        isSeparateFromConventional: true,
        isActive: false,
      });

      expect(builder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Ondas Actualizadas',
          category: 'adicional',
          description: 'Nueva desc',
          price_usd: 90,
          is_separate_from_conventional: true,
          is_active: false,
          updated_at: expect.any(String),
        }),
      );
      expect(builder.eq).toHaveBeenCalledWith('id', 'sp-1');
      expect(updated.isActive).toBe(false);
    });

    it('propagates update errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Update price failed' } }));

      await expect(
        repository.updateServicePrice('sp-1', {
          name: 'X',
          category: 'sesion',
          description: '',
          priceUsd: 10,
          isSeparateFromConventional: false,
          isActive: true,
        }),
      ).rejects.toThrow('Update price failed');
    });
  });

  describe('deleteServicePrice', () => {
    it('deletes only non-system service prices by id', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.deleteServicePrice('sp-9');

      expect(fromMock).toHaveBeenCalledWith('service_prices');
      expect(builder.delete).toHaveBeenCalledTimes(1);
      expect(builder.eq).toHaveBeenNthCalledWith(1, 'id', 'sp-9');
      expect(builder.eq).toHaveBeenNthCalledWith(2, 'is_system', false);
    });

    it('propagates delete errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Delete price failed' } }));

      await expect(repository.deleteServicePrice('sp-9')).rejects.toThrow('Delete price failed');
    });
  });
});
