import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { authGuard, guestGuard, roleGuard } from './auth.guard';
import { AuthService, StaffRole } from './auth.service';

describe('auth guards', () => {
  const dummyRoute = {} as ActivatedRouteSnapshot;
  const dummyState = {} as RouterStateSnapshot;

  function setup(opts: {
    authenticated: boolean;
    role?: StaffRole | null;
    defaultRoute?: string;
  }) {
    const allowedCheck = vi.fn((roles: readonly StaffRole[]) =>
      opts.role ? roles.includes(opts.role) : false,
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            waitUntilReady: vi.fn().mockResolvedValue(undefined),
            isAuthenticated: vi.fn(() => opts.authenticated),
            hasAnyRole: allowedCheck,
            defaultRouteForRole: vi.fn(() => opts.defaultRoute ?? '/agenda'),
          },
        },
      ],
    });

    return TestBed.inject(Router);
  }

  it('authGuard allows authenticated users and redirects guests to /login', async () => {
    setup({ authenticated: true });
    const allowed = await TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState));
    expect(allowed).toBe(true);

    TestBed.resetTestingModule();
    const router = setup({ authenticated: false });
    const result = await TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState));
    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');
  });

  it('guestGuard allows unauthenticated users and redirects authenticated users to default route', async () => {
    setup({ authenticated: false });
    const allowed = await TestBed.runInInjectionContext(() => guestGuard(dummyRoute, dummyState));
    expect(allowed).toBe(true);

    TestBed.resetTestingModule();
    const router = setup({ authenticated: true, defaultRoute: '/estacion' });
    const result = await TestBed.runInInjectionContext(() => guestGuard(dummyRoute, dummyState));
    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/estacion');
  });

  it('roleGuard allows matching roles, redirects non-matching roles, and sends guests to /login', async () => {
    const guard = roleGuard(['admin', 'recepcion']);

    setup({ authenticated: true, role: 'admin' });
    expect(await TestBed.runInInjectionContext(() => guard(dummyRoute, dummyState))).toBe(true);

    TestBed.resetTestingModule();
    const router1 = setup({ authenticated: true, role: 'fisioterapeuta', defaultRoute: '/estacion' });
    const redirected = await TestBed.runInInjectionContext(() => guard(dummyRoute, dummyState));
    expect(router1.serializeUrl(redirected as UrlTree)).toBe('/estacion');

    TestBed.resetTestingModule();
    const router2 = setup({ authenticated: false, role: null });
    const loginRedirect = await TestBed.runInInjectionContext(() => guard(dummyRoute, dummyState));
    expect(router2.serializeUrl(loginRedirect as UrlTree)).toBe('/login');
  });
});
