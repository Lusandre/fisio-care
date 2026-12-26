import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseMessageTemplateRepository } from './supabase-message-template.repository';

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

describe('SupabaseMessageTemplateRepository', () => {
  let repository: SupabaseMessageTemplateRepository;
  let fromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseMessageTemplateRepository,
        {
          provide: SupabaseClientService,
          useValue: { client: { from: fromMock } },
        },
      ],
    });

    repository = TestBed.inject(SupabaseMessageTemplateRepository);
  });

  describe('loadTemplates', () => {
    it('loads message_templates ordered by sort_order and created_at asc and maps snake_case rows', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'tpl-1',
            template_key: 'appointment_confirmation',
            name: 'Confirmación',
            category: 'confirmacion_cita',
            description: 'Confirmar asistencia',
            body: 'Hola {{paciente}}',
            is_system: true,
            is_active: true,
            sort_order: 1,
            updated_at: '2026-12-20T09:00:00.000Z',
          },
          {
            id: 'tpl-2',
            template_key: null,
            name: 'Seguimiento',
            category: undefined,
            is_system: false,
            is_active: undefined,
            sort_order: undefined,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const templates = await repository.loadTemplates();

      expect(fromMock).toHaveBeenCalledWith('message_templates');
      expect(builder.select).toHaveBeenCalledWith('*');
      expect(builder.order).toHaveBeenNthCalledWith(1, 'sort_order', { ascending: true });
      expect(builder.order).toHaveBeenNthCalledWith(2, 'created_at', { ascending: true });
      expect(templates[0]).toEqual({
        id: 'tpl-1',
        templateKey: 'appointment_confirmation',
        name: 'Confirmación',
        category: 'confirmacion_cita',
        description: 'Confirmar asistencia',
        body: 'Hola {{paciente}}',
        isSystem: true,
        isActive: true,
        sortOrder: 1,
        updatedAt: '2026-12-20T09:00:00.000Z',
      });
      expect(templates[1].category).toBe('whatsapp');
      expect(templates[1].isActive).toBe(true);
      expect(templates[1].sortOrder).toBe(0);
    });

    it('propagates load errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Templates load error' } }));

      await expect(repository.loadTemplates()).rejects.toThrow('Templates load error');
    });
  });

  describe('createTemplate', () => {
    it('trims text fields, sets is_system false and sort_order 100, and maps returned row', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'tpl-9',
          template_key: null,
          name: 'Bienvenida',
          category: 'whatsapp',
          description: 'Saludo inicial',
          body: 'Bienvenido {{paciente}}',
          is_system: false,
          is_active: true,
          sort_order: 100,
          updated_at: '2026-12-21T08:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const created = await repository.createTemplate({
        name: '  Bienvenida  ',
        category: 'whatsapp',
        description: '  Saludo inicial ',
        body: '  Bienvenido {{paciente}}  ',
        isActive: true,
      });

      expect(builder.insert).toHaveBeenCalledWith({
        name: 'Bienvenida',
        category: 'whatsapp',
        description: 'Saludo inicial',
        body: 'Bienvenido {{paciente}}',
        is_system: false,
        is_active: true,
        sort_order: 100,
      });
      expect(builder.single).toHaveBeenCalledTimes(1);
      expect(created.id).toBe('tpl-9');
      expect(created.isSystem).toBe(false);
    });

    it('propagates create errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Insert template failed' } }));

      await expect(
        repository.createTemplate({
          name: 'Test',
          category: 'whatsapp',
          description: '',
          body: 'Hola',
          isActive: true,
        }),
      ).rejects.toThrow('Insert template failed');
    });
  });

  describe('updateTemplate', () => {
    it('updates trimmed fields with updated_at filtered by id', async () => {
      const builder = createQueryBuilder({
        data: {
          id: 'tpl-9',
          template_key: null,
          name: 'Actualizada',
          category: 'confirmacion_cita',
          description: 'Desc',
          body: 'Cuerpo',
          is_system: false,
          is_active: false,
          sort_order: 100,
          updated_at: '2026-12-22T08:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(builder);

      const updated = await repository.updateTemplate('tpl-9', {
        name: '  Actualizada ',
        category: 'confirmacion_cita',
        description: ' Desc ',
        body: ' Cuerpo ',
        isActive: false,
      });

      expect(builder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Actualizada',
          category: 'confirmacion_cita',
          description: 'Desc',
          body: 'Cuerpo',
          is_active: false,
          updated_at: expect.any(String),
        }),
      );
      expect(builder.eq).toHaveBeenCalledWith('id', 'tpl-9');
      expect(updated.isActive).toBe(false);
    });

    it('propagates update errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Update template failed' } }));

      await expect(
        repository.updateTemplate('tpl-9', {
          name: 'X',
          category: 'whatsapp',
          description: '',
          body: 'Y',
          isActive: true,
        }),
      ).rejects.toThrow('Update template failed');
    });
  });

  describe('deleteTemplate', () => {
    it('deletes only non-system templates matching id', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      await repository.deleteTemplate('tpl-9');

      expect(fromMock).toHaveBeenCalledWith('message_templates');
      expect(builder.delete).toHaveBeenCalledTimes(1);
      expect(builder.eq).toHaveBeenNthCalledWith(1, 'id', 'tpl-9');
      expect(builder.eq).toHaveBeenNthCalledWith(2, 'is_system', false);
    });

    it('propagates delete errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Delete failed' } }));

      await expect(repository.deleteTemplate('tpl-9')).rejects.toThrow('Delete failed');
    });
  });
});
