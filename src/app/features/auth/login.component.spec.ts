import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

interface TestableLoginComponent {
  mode: WritableSignal<'login' | 'reset'>;
  showPassword: WritableSignal<boolean>;
  capsLockOn: WritableSignal<boolean>;
  rememberEmail: WritableSignal<boolean>;
  submitted: WritableSignal<boolean>;
  submitting: WritableSignal<boolean>;
  errorMessage: WritableSignal<string | null>;
  resetSentMessage: WritableSignal<string | null>;
  loginForm: FormGroup<{
    email: FormControl<string>;
    password: FormControl<string>;
  }>;
  resetForm: FormGroup<{
    email: FormControl<string>;
  }>;
  onPasswordKeyEvent(event: KeyboardEvent): void;
  toggleRememberEmail(event: Event): void;
  openResetMode(): void;
  backToLogin(): void;
  submit(): Promise<void>;
  submitPasswordReset(): Promise<void>;
  loginWithDemoRole(role: StaffRole): Promise<void>;
}

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: TestableLoginComponent;
  let router: Router;
  let authMock: {
    signIn: ReturnType<typeof vi.fn>;
    requestPasswordReset: ReturnType<typeof vi.fn>;
    signInDemoRole: ReturnType<typeof vi.fn>;
    defaultRouteForRole: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();

    authMock = {
      signIn: vi.fn().mockResolvedValue({ error: null }),
      requestPasswordReset: vi.fn().mockResolvedValue({ error: null }),
      signInDemoRole: vi.fn(),
      defaultRouteForRole: vi.fn().mockReturnValue('/agenda'),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance as unknown as TestableLoginComponent;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should create with default login mode', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.mode()).toBe('login');
    expect(component.showPassword()).toBe(false);
    expect(component.submitting()).toBe(false);
    expect(component.errorMessage()).toBeNull();
  });

  it('should prefill remembered email from localStorage', () => {
    localStorage.setItem('fisio_remembered_email', 'dra@fisio.ve');
    const newFixture = TestBed.createComponent(LoginComponent);
    const comp = newFixture.componentInstance as unknown as TestableLoginComponent;
    newFixture.detectChanges();

    expect(comp.loginForm.controls.email.value).toBe('dra@fisio.ve');
    expect(comp.rememberEmail()).toBe(true);
  });

  it('should detect CapsLock modifier state on password key events', () => {
    const event = {
      getModifierState: (key: string) => key === 'CapsLock',
    } as unknown as KeyboardEvent;

    component.onPasswordKeyEvent(event);
    expect(component.capsLockOn()).toBe(true);
  });

  it('should toggle rememberEmail and clear localStorage when unchecked', () => {
    localStorage.setItem('fisio_remembered_email', 'test@fisio.ve');
    const event = { target: { checked: false } } as unknown as Event;

    component.toggleRememberEmail(event);

    expect(component.rememberEmail()).toBe(false);
    expect(localStorage.getItem('fisio_remembered_email')).toBeNull();
  });

  it('should switch to reset mode carrying current email and switch back', () => {
    component.loginForm.controls.email.setValue('user@clinic.ve');
    component.errorMessage.set('Some error');

    component.openResetMode();
    expect(component.mode()).toBe('reset');
    expect(component.resetForm.controls.email.value).toBe('user@clinic.ve');
    expect(component.errorMessage()).toBeNull();

    component.backToLogin();
    expect(component.mode()).toBe('login');
  });

  it('should not call signIn when loginForm is invalid', async () => {
    component.loginForm.setValue({ email: 'not-an-email', password: '123' });

    await component.submit();

    expect(component.submitted()).toBe(true);
    expect(authMock.signIn).not.toHaveBeenCalled();
  });

  it('should sign in, save remembered email, and navigate on success', async () => {
    component.rememberEmail.set(true);
    component.loginForm.setValue({ email: '  ADMIN@FISIO.VE ', password: 'secret123' });

    await component.submit();

    expect(authMock.signIn).toHaveBeenCalledWith('admin@fisio.ve', 'secret123');
    expect(localStorage.getItem('fisio_remembered_email')).toBe('admin@fisio.ve');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/agenda');
    expect(component.submitting()).toBe(false);
  });

  it('should show network error message when signIn returns NETWORK_ERROR', async () => {
    authMock.signIn.mockResolvedValue({ error: 'NETWORK_ERROR' });
    component.loginForm.setValue({ email: 'admin@fisio.ve', password: 'secret123' });

    await component.submit();

    expect(component.errorMessage()).toContain('Sin conexión con el servidor');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should show credentials error message on invalid login error', async () => {
    authMock.signIn.mockResolvedValue({ error: 'Invalid login credentials' });
    component.loginForm.setValue({ email: 'admin@fisio.ve', password: 'secret123' });

    await component.submit();

    expect(component.errorMessage()).toContain('Correo o contraseña incorrectos');
  });

  it('should submit password reset and show confirmation message', async () => {
    component.resetForm.controls.email.setValue('  FISIO@CLINIC.VE ');

    await component.submitPasswordReset();

    expect(authMock.requestPasswordReset).toHaveBeenCalledWith('fisio@clinic.ve');
    expect(component.resetSentMessage()).toContain('fisio@clinic.ve');
    expect(component.submitting()).toBe(false);
  });

  it('should show error when password reset fails', async () => {
    authMock.requestPasswordReset.mockResolvedValue({ error: 'NETWORK_ERROR' });
    component.resetForm.controls.email.setValue('fisio@clinic.ve');

    await component.submitPasswordReset();

    expect(component.errorMessage()).toContain('Sin conexión con el servidor');
    expect(component.resetSentMessage()).toBeNull();
  });

  it('should log in with demo role and navigate to its default route', async () => {
    authMock.defaultRouteForRole.mockReturnValue('/estacion');

    await component.loginWithDemoRole('fisioterapeuta');

    expect(authMock.signInDemoRole).toHaveBeenCalledWith('fisioterapeuta');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/estacion');
  });
});
