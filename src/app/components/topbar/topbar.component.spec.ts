import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffProfile } from '../../core/auth/auth.service';
import { TopbarComponent } from './topbar.component';

const MOCK_PROFILE: StaffProfile = {
  id: 'u-1',
  fullName: 'Dr. Ricardo Morales',
  role: 'admin',
  specialty: 'Dirección Clínica',
  avatarInitials: 'RM',
  isActive: true,
};

describe('TopbarComponent', () => {
  let fixture: ComponentFixture<TopbarComponent>;
  let component: TopbarComponent;
  let profileSignal: ReturnType<typeof signal<StaffProfile | null>>;
  let roleLabelSignal: ReturnType<typeof signal<string>>;
  let loadingSignal: ReturnType<typeof signal<boolean>>;
  let signOutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    profileSignal = signal<StaffProfile | null>(MOCK_PROFILE);
    roleLabelSignal = signal<string>('Administrador');
    loadingSignal = signal<boolean>(false);
    signOutSpy = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [TopbarComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            profile: profileSignal.asReadonly(),
            roleLabel: roleLabelSignal.asReadonly(),
            loading: loadingSignal.asReadonly(),
            signingOut: signal(false).asReadonly(),
            defaultRouteForRole: () => '/agenda',
            signOut: signOutSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TopbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and render brand title and authenticated user info', () => {
    expect(component).toBeTruthy();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('FisioCare');
    expect(text).toContain('Dr. Ricardo Morales');
    expect(text).toContain('Administrador');
    expect(text).toContain('RM');
  });

  it('should emit openMobileMenu when mobile menu button is clicked', () => {
    const spy = vi.fn();
    component.openMobileMenu.subscribe(spy);

    const btn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Abrir menú lateral"]',
    );
    expect(btn).not.toBeNull();
    btn?.click();

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should toggle user menu on user button click and close on Escape', () => {
    const el = fixture.nativeElement as HTMLElement;
    const avatarBtn = el.querySelector<HTMLButtonElement>(
      'button[aria-controls="topbar-user-popover"]',
    );
    expect(avatarBtn).not.toBeNull();
    expect(avatarBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#topbar-user-popover')).toBeNull();

    avatarBtn?.click();
    fixture.detectChanges();
    expect(avatarBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('#topbar-user-popover')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(avatarBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#topbar-user-popover')).toBeNull();
  });

  it('should close user menu and call auth.signOut when clicking Cerrar sesión', () => {
    const el = fixture.nativeElement as HTMLElement;
    const avatarBtn = el.querySelector<HTMLButtonElement>(
      'button[aria-controls="topbar-user-popover"]',
    );
    avatarBtn?.click();
    fixture.detectChanges();

    const signOutBtn = el.querySelector<HTMLButtonElement>('#topbar-user-popover button');
    expect(signOutBtn).not.toBeNull();
    signOutBtn?.click();
    fixture.detectChanges();

    expect(signOutSpy).toHaveBeenCalledTimes(1);
    expect(el.querySelector('#topbar-user-popover')).toBeNull();
  });

  it('should render loading skeletons when profile is null and auth is loading', () => {
    profileSignal.set(null);
    loadingSignal.set(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('button[aria-controls="topbar-user-popover"]')).toBeNull();
    expect(el.querySelectorAll('.motion-safe\\:animate-pulse').length).toBeGreaterThan(0);
  });
});
