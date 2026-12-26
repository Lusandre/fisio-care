import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClientService } from './supabase-client.service';
import { SupabaseUsersRepository } from './supabase-users.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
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
    update: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'update', 'eq', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabaseUsersRepository', () => {
  let repository: SupabaseUsersRepository;
  let fromMock: ReturnType<typeof vi.fn>;
  let invokeMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();
    invokeMock = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        SupabaseUsersRepository,
        {
          provide: SupabaseClientService,
          useValue: {
            client: {
              from: fromMock,
              functions: { invoke: invokeMock },
            },
          },
        },
      ],
    });

    repository = TestBed.inject(SupabaseUsersRepository);
  });

  describe('listUsers', () => {
    it('loads profiles ordered by created_at desc and maps snake_case rows to ManagedUser', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'u-1',
            full_name: 'Lcda. Yudleydis León',
            email: 'yudleydis@fisio.com',
            role: 'admin',
            specialty: 'Traumatológica',
            avatar_initials: 'YL',
            is_active: true,
            created_at: '2026-12-01T10:15:00.000Z',
          },
          {
            id: 'u-2',
            full_name: 'Recepción',
            email: null,
            role: 'recepcion',
            specialty: null,
            avatar_initials: 'RC',
            is_active: false,
            created_at: '2026-12-05T14:00:00.000Z',
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const res = await repository.listUsers();

      expect(fromMock).toHaveBeenCalledWith('profiles');
      expect(builder.select).toHaveBeenCalledWith(
        'id, full_name, email, role, specialty, avatar_initials, is_active, created_at',
      );
      expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(res.error).toBeNull();
      expect(res.data).toEqual([
        {
          id: 'u-1',
          fullName: 'Lcda. Yudleydis León',
          email: 'yudleydis@fisio.com',
          role: 'admin',
          specialty: 'Traumatológica',
          avatarInitials: 'YL',
          isActive: true,
          createdAt: '2026-12-01',
        },
        {
          id: 'u-2',
          fullName: 'Recepción',
          email: 'Sin correo registrado',
          role: 'recepcion',
          specialty: null,
          avatarInitials: 'RC',
          isActive: false,
          createdAt: '2026-12-05',
        },
      ]);
    });

    it('returns empty list and error message when query fails', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Profiles access denied' } }));

      const res = await repository.listUsers();

      expect(res).toEqual({ data: [], error: 'Profiles access denied' });
    });
  });

  describe('createUser & updateUser (manage-users Edge Function)', () => {
    it('createUser invokes manage-users edge function with action create and maps returned user', async () => {
      invokeMock.mockResolvedValue({
        data: {
          user: {
            id: 'u-10',
            full_name: 'Dr. Luis',
            email: 'luis@fisio.com',
            role: 'fisioterapeuta',
            specialty: 'Deportiva',
            avatar_initials: 'DL',
            is_active: true,
            created_at: '2026-12-20T08:00:00.000Z',
          },
        },
        error: null,
      });

      const res = await repository.createUser({
        fullName: 'Dr. Luis',
        email: 'luis@fisio.com',
        password: 'Secret123!',
        role: 'fisioterapeuta',
        specialty: 'Deportiva',
      });

      expect(invokeMock).toHaveBeenCalledWith('manage-users', {
        body: {
          action: 'create',
          fullName: 'Dr. Luis',
          email: 'luis@fisio.com',
          password: 'Secret123!',
          role: 'fisioterapeuta',
          specialty: 'Deportiva',
        },
      });
      expect(res.error).toBeNull();
      expect(res.data?.id).toBe('u-10');
      expect(res.data?.createdAt).toBe('2026-12-20');
    });

    it('updateUser invokes manage-users with action update and defaults omitted password to empty string', async () => {
      invokeMock.mockResolvedValue({
        data: {
          user: {
            id: 'u-10',
            full_name: 'Dr. Luis Actualizado',
            email: 'luis@fisio.com',
            role: 'admin',
            specialty: 'General',
            avatar_initials: 'DL',
            is_active: true,
            created_at: '2026-12-20T08:00:00.000Z',
          },
        },
        error: null,
      });

      const res = await repository.updateUser('u-10', {
        fullName: 'Dr. Luis Actualizado',
        email: 'luis@fisio.com',
        role: 'admin',
        specialty: 'General',
      });

      expect(invokeMock).toHaveBeenCalledWith('manage-users', {
        body: {
          action: 'update',
          userId: 'u-10',
          fullName: 'Dr. Luis Actualizado',
          email: 'luis@fisio.com',
          password: '',
          role: 'admin',
          specialty: 'General',
        },
      });
      expect(res.error).toBeNull();
      expect(res.data?.role).toBe('admin');
    });

    it('extracts JSON error from edge function error context when available', async () => {
      invokeMock.mockResolvedValue({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: {
            json: vi.fn().mockResolvedValue({ error: 'El correo ya está registrado.' }),
          },
        },
      });

      const res = await repository.createUser({
        fullName: 'Dup',
        email: 'dup@fisio.com',
        role: 'recepcion',
        specialty: '',
      });

      expect(res).toEqual({ data: null, error: 'El correo ya está registrado.' });
    });

    it('falls back to error.message when context.json rejects', async () => {
      invokeMock.mockResolvedValue({
        data: null,
        error: {
          message: 'Network timeout',
          context: {
            json: vi.fn().mockRejectedValue(new Error('Invalid JSON')),
          },
        },
      });

      const res = await repository.createUser({
        fullName: 'Err',
        email: 'err@fisio.com',
        role: 'recepcion',
        specialty: '',
      });

      expect(res).toEqual({ data: null, error: 'Network timeout' });
    });

    it('returns data.error when function returns logical error payload', async () => {
      invokeMock.mockResolvedValue({
        data: { error: 'Rol no permitido' },
        error: null,
      });

      const res = await repository.createUser({
        fullName: 'Err',
        email: 'err@fisio.com',
        role: 'recepcion',
        specialty: '',
      });

      expect(res).toEqual({ data: null, error: 'Rol no permitido' });
    });

    it('returns fallback error when function succeeds without user payload', async () => {
      invokeMock.mockResolvedValue({
        data: {},
        error: null,
      });

      const res = await repository.createUser({
        fullName: 'Empty',
        email: 'empty@fisio.com',
        role: 'recepcion',
        specialty: '',
      });

      expect(res).toEqual({
        data: null,
        error: 'Respuesta inesperada del servidor de usuarios.',
      });
    });
  });

  describe('updateUserRole & setUserActive', () => {
    it('updateUserRole updates role on profiles by user id', async () => {
      const builder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(builder);

      const res = await repository.updateUserRole('u-5', 'admin');

      expect(fromMock).toHaveBeenCalledWith('profiles');
      expect(builder.update).toHaveBeenCalledWith({ role: 'admin' });
      expect(builder.eq).toHaveBeenCalledWith('id', 'u-5');
      expect(res).toEqual({ error: null });
    });

    it('setUserActive updates is_active on profiles and returns error message on failure', async () => {
      const builder = createQueryBuilder({ error: { message: 'Cannot deactivate self' } });
      fromMock.mockReturnValue(builder);

      const res = await repository.setUserActive('u-5', false);

      expect(builder.update).toHaveBeenCalledWith({ is_active: false });
      expect(builder.eq).toHaveBeenCalledWith('id', 'u-5');
      expect(res).toEqual({ error: 'Cannot deactivate self' });
    });
  });
});
