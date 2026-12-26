import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import {
  CreateManagedUserDto,
  ManagedUser,
  USERS_REPOSITORY,
  UpdateManagedUserDto,
  UsersRepository,
} from '../core/repositories/users.repository';
import { UserManagementService } from './user-management.service';

function makeUser(overrides: Partial<ManagedUser> = {}): ManagedUser {
  return {
    id: 'usr-1',
    fullName: 'Lic. Valeria Mendoza',
    email: 'valeria@fisiocare.com',
    role: 'fisioterapeuta',
    specialty: 'Traumatológica',
    avatarInitials: 'VM',
    isActive: true,
    createdAt: '2026-12-01',
    ...overrides,
  };
}

describe('UserManagementService', () => {
  let service: UserManagementService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let notifySpy: ReturnType<typeof vi.fn>;
  let repoMock: {
    listUsers: ReturnType<typeof vi.fn>;
    createUser: ReturnType<typeof vi.fn>;
    updateUser: ReturnType<typeof vi.fn>;
    updateUserRole: ReturnType<typeof vi.fn>;
    setUserActive: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<{ id: string } | null>(null);
    notifySpy = vi.fn();
    repoMock = {
      listUsers: vi.fn().mockResolvedValue({ data: [], error: null }),
      createUser: vi.fn(),
      updateUser: vi.fn(),
      updateUserRole: vi.fn().mockResolvedValue({ error: null }),
      setUserActive: vi.fn().mockResolvedValue({ error: null }),
    };

    TestBed.configureTestingModule({
      providers: [
        UserManagementService,
        { provide: USERS_REPOSITORY, useValue: repoMock as unknown as UsersRepository },
        { provide: AuthService, useValue: { user: userSignal } },
        { provide: ErrorNotificationService, useValue: { notify: notifySpy } },
      ],
    });

    service = TestBed.inject(UserManagementService);
  });

  it('loads users from repository and computes activeCount', async () => {
    const users = [
      makeUser({ id: 'u1', isActive: true }),
      makeUser({ id: 'u2', email: 'b@fisiocare.com', isActive: false }),
      makeUser({ id: 'u3', email: 'c@fisiocare.com', isActive: true }),
    ];
    repoMock.listUsers.mockResolvedValueOnce({ data: users, error: null });

    await service.refreshFromSupabase();

    expect(service.users()).toEqual(users);
    expect(service.activeCount()).toBe(2);
    expect(service.loading()).toBe(false);
    expect(service.loadError()).toBeNull();
  });

  it('captures loadError when listUsers returns an error', async () => {
    repoMock.listUsers.mockResolvedValueOnce({ data: [], error: 'Forbidden' });

    await service.refreshFromSupabase();

    expect(service.loadError()).toBe('Forbidden');
    expect(service.loading()).toBe(false);
  });

  it('creates a new user and prepends it to the users list', async () => {
    const created = makeUser({ id: 'u-new', fullName: 'Dr. Nuevo' });
    repoMock.createUser.mockResolvedValueOnce({ data: created, error: null });

    const dto: CreateManagedUserDto = {
      fullName: 'Dr. Nuevo',
      email: 'nuevo@fisiocare.com',
      password: 'Password123!',
      role: 'admin',
      specialty: 'Dirección',
    };
    const res = await service.createUser(dto);

    expect(res.error).toBeNull();
    expect(service.users()[0]).toEqual(created);
    expect(service.saving()).toBe(false);
  });

  it('returns friendly error when createUser fails or throws', async () => {
    repoMock.createUser.mockResolvedValueOnce({ data: null, error: 'Email already exists' });
    const dto: CreateManagedUserDto = {
      fullName: 'Test',
      email: 'dup@fisiocare.com',
      role: 'recepcion',
      specialty: '',
    };

    const res1 = await service.createUser(dto);
    expect(res1.error).toBeTruthy();

    repoMock.createUser.mockRejectedValueOnce(new Error('Network down'));
    const res2 = await service.createUser(dto);
    expect(res2.error).toBeTruthy();
    expect(service.saving()).toBe(false);
  });

  it('updates user details, role, and active status', async () => {
    const u1 = makeUser({ id: 'u1', role: 'fisioterapeuta', isActive: true });
    repoMock.listUsers.mockResolvedValueOnce({ data: [u1], error: null });
    await service.refreshFromSupabase();

    const updatedUser = { ...u1, fullName: 'Lic. Valeria Editada', role: 'admin' as const };
    repoMock.updateUser.mockResolvedValueOnce({ data: updatedUser, error: null });
    const updateDto: UpdateManagedUserDto = {
      fullName: 'Lic. Valeria Editada',
      email: u1.email,
      role: 'admin',
      specialty: 'Traumatológica',
    };
    const updateRes = await service.updateUser('u1', updateDto);
    expect(updateRes.error).toBeNull();
    expect(service.users()[0].fullName).toBe('Lic. Valeria Editada');

    await service.updateUserRole('u1', 'recepcion');
    expect(service.users()[0].role).toBe('recepcion');

    await service.toggleUserActive('u1');
    expect(service.users()[0].isActive).toBe(false);
    expect(service.activeCount()).toBe(0);
  });

  it('notifies and preserves state when updateUserRole or toggleUserActive fails', async () => {
    const u1 = makeUser({ id: 'u1', role: 'fisioterapeuta', isActive: true });
    repoMock.listUsers.mockResolvedValueOnce({ data: [u1], error: null });
    await service.refreshFromSupabase();

    repoMock.updateUserRole.mockResolvedValueOnce({ error: 'RLS denied' });
    await service.updateUserRole('u1', 'admin');
    expect(service.users()[0].role).toBe('fisioterapeuta');
    expect(notifySpy).toHaveBeenCalledTimes(1);

    repoMock.setUserActive.mockRejectedValueOnce(new Error('Timeout'));
    await service.toggleUserActive('u1');
    expect(service.users()[0].isActive).toBe(true);
    expect(notifySpy).toHaveBeenCalledTimes(2);
  });
});
