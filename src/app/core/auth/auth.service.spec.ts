import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseClientService } from '../repositories/supabase/supabase-client.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let router: Router;
  let authStateCallback: ((event: string, session: unknown) => void) | null = null;

  const mockProfileRow = {
    id: 'user-1',
    full_name: 'Lic. Ana Ruiz',
    role: 'fisioterapeuta',
    specialty: 'Deportiva',
    avatar_initials: 'AR',
    is_active: true,
  };

  let getSessionMock: ReturnType<typeof vi.fn>;
  let signInWithPasswordMock: ReturnType<typeof vi.fn>;
  let resetPasswordForEmailMock: ReturnType<typeof vi.fn>;
  let signOutMock: ReturnType<typeof vi.fn>;
  let singleMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    authStateCallback = null;

    getSessionMock = vi.fn().mockResolvedValue({ data: { session: null } });
    signInWithPasswordMock = vi.fn().mockResolvedValue({
      data: { user: { id: 'user-1', email: 'ana@fisio.test' } },
      error: null,
    });
    resetPasswordForEmailMock = vi.fn().mockResolvedValue({ error: null });
    signOutMock = vi.fn().mockResolvedValue({ error: null });
    singleMock = vi.fn().mockResolvedValue({ data: mockProfileRow });

    const mockSupabaseClient = {
      auth: {
        getSession: getSessionMock,
        onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
          authStateCallback = cb;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
        signInWithPassword: signInWithPasswordMock,
        resetPasswordForEmail: resetPasswordForEmailMock,
        signOut: signOutMock,
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: singleMock,
          })),
        })),
      })),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([]),
        { provide: SupabaseClientService, useValue: { client: mockSupabaseClient } },
      ],
    });

    service = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('initializes unauthenticated when getSession returns null', async () => {
    await service.waitUntilReady();
    expect(service.loading()).toBe(false);
    expect(service.isAuthenticated()).toBe(false);
    expect(service.role()).toBeNull();
    expect(service.roleLabel()).toBe('');
    expect(service.hasAnyRole(['admin'])).toBe(false);
    expect(service.defaultRouteForRole()).toBe('/login');
  });

  it('signs in with email and password, loads profile, and resolves role routes', async () => {
    await service.waitUntilReady();
    const res = await service.signIn('  ANA@fisio.test ', 'secret123');

    expect(res).toEqual({ error: null });
    expect(signInWithPasswordMock).toHaveBeenCalledWith({
      email: 'ana@fisio.test',
      password: 'secret123',
    });
    expect(service.isAuthenticated()).toBe(true);
    expect(service.role()).toBe('fisioterapeuta');
    expect(service.roleLabel()).toBe('Fisioterapeuta');
    expect(service.hasAnyRole(['fisioterapeuta', 'admin'])).toBe(true);
    expect(service.hasAnyRole(['recepcion'])).toBe(false);
    expect(service.defaultRouteForRole()).toBe('/estacion');
    expect(service.defaultRouteForRole('admin')).toBe('/agenda');
    expect(service.defaultRouteForRole('recepcion')).toBe('/agenda');
    expect(service.defaultRouteForRole('pasante')).toBe('/estacion');
  });

  it('returns error message when Supabase signIn fails or throws', async () => {
    await service.waitUntilReady();

    signInWithPasswordMock.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    });
    expect(await service.signIn('a@b.com', 'bad')).toEqual({ error: 'Invalid login credentials' });

    signInWithPasswordMock.mockRejectedValueOnce(new Error('offline'));
    expect(await service.signIn('a@b.com', 'bad')).toEqual({ error: 'NETWORK_ERROR' });
  });

  it('requests password reset and handles errors gracefully', async () => {
    await service.waitUntilReady();
    expect(await service.requestPasswordReset(' User@Example.com ')).toEqual({ error: null });
    expect(resetPasswordForEmailMock).toHaveBeenCalledWith(
      'user@example.com',
      expect.objectContaining({ redirectTo: expect.stringContaining('/login') }),
    );

    resetPasswordForEmailMock.mockRejectedValueOnce(new Error('network'));
    expect(await service.requestPasswordReset('user@example.com')).toEqual({
      error: 'NETWORK_ERROR',
    });
  });

  it('supports demo role sign-in and clears state + storage on signOut', async () => {
    await service.waitUntilReady();
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    service.signInDemoRole('recepcion');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.role()).toBe('recepcion');
    expect(localStorage.getItem('fisio_demo_auth_role_v1')).toBe('recepcion');

    await service.signOut();
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(service.isAuthenticated()).toBe(false);
    expect(service.profile()).toBeNull();
    expect(localStorage.getItem('fisio_demo_auth_role_v1')).toBeNull();
    expect(navSpy).toHaveBeenCalledWith(['/login']);
  });

  it('clears user and profile when auth state changes to signed out', async () => {
    await service.waitUntilReady();
    await service.signIn('ana@fisio.test', 'secret');
    expect(service.isAuthenticated()).toBe(true);

    authStateCallback?.('SIGNED_OUT', null);
    expect(service.isAuthenticated()).toBe(false);
    expect(service.profile()).toBeNull();
  });
});
