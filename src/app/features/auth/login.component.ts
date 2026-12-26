import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideAlertCircle,
  lucideArrowLeft,
  lucideArrowRight,
  lucideCheckCircle2,
  lucideEye,
  lucideEyeOff,
  lucideKeyRound,
  lucideLock,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { environment } from '../../../environments/environment';
import { AuthService, StaffRole } from '../../core/auth/auth.service';

const REMEMBERED_EMAIL_KEY = 'fisio_remembered_email';

interface DemoRoleOption {
  role: StaffRole;
  title: string;
  subtitle: string;
}

const DEMO_ROLE_OPTIONS: readonly DemoRoleOption[] = [
  {
    role: 'admin',
    title: 'Administrador',
    subtitle: 'Acceso total y tasa BCV',
  },
  {
    role: 'recepcion',
    title: 'Asistente de Recepción',
    subtitle: 'Agenda, pacientes y caja',
  },
  {
    role: 'fisioterapeuta',
    title: 'Fisioterapeuta',
    subtitle: 'Camillas, evolución e historia',
  },
  {
    role: 'pasante',
    title: 'Pasante',
    subtitle: 'Atención en sala y agenda',
  },
];

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmButton,
    HlmSpinner,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideEye,
      lucideEyeOff,
      lucideAlertCircle,
      lucideCheckCircle2,
      lucideActivity,
      lucideKeyRound,
      lucideArrowLeft,
      lucideArrowRight,
      lucideLock,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly useSupabase = environment.useSupabase;
  protected readonly demoRoles = DEMO_ROLE_OPTIONS;
  protected readonly clinicBeds = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const;
  protected readonly shiftGreeting = this.buildShiftGreeting();
  protected readonly todayLabel = this.buildTodayLabel();

  private readonly initialRememberedEmail = this.loadRememberedEmail();

  protected readonly mode = signal<'login' | 'reset'>('login');
  protected readonly showPassword = signal(false);
  protected readonly capsLockOn = signal(false);
  protected readonly rememberEmail = signal(Boolean(this.initialRememberedEmail));
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly resetSentMessage = signal<string | null>(null);

  protected readonly loginForm = this.fb.nonNullable.group({
    email: [this.initialRememberedEmail, [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected readonly resetForm = this.fb.nonNullable.group({
    email: [this.initialRememberedEmail, [Validators.required, Validators.email]],
  });

  protected onPasswordKeyEvent(event: KeyboardEvent): void {
    if (typeof event.getModifierState === 'function') {
      this.capsLockOn.set(event.getModifierState('CapsLock'));
    }
  }

  protected toggleRememberEmail(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.rememberEmail.set(checked);
    if (!checked) {
      this.clearRememberedEmail();
    }
  }

  protected openResetMode(): void {
    this.errorMessage.set(null);
    this.resetSentMessage.set(null);
    this.submitted.set(false);
    const currentEmail = this.loginForm.controls.email.value.trim();
    if (currentEmail) {
      this.resetForm.controls.email.setValue(currentEmail);
    }
    this.mode.set('reset');
  }

  protected backToLogin(): void {
    this.errorMessage.set(null);
    this.resetSentMessage.set(null);
    this.submitted.set(false);
    this.mode.set('login');
  }

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);

    const trimmedEmail = this.loginForm.controls.email.value.trim().toLowerCase();
    this.loginForm.controls.email.setValue(trimmedEmail);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const { email, password } = this.loginForm.getRawValue();
      const { error } = await this.auth.signIn(email, password);
      if (error) {
        if (error === 'NETWORK_ERROR' || error.toLowerCase().includes('fetch')) {
          this.errorMessage.set(
            'Sin conexión con el servidor. Verifica tu internet e intenta de nuevo.',
          );
        } else {
          this.errorMessage.set('Correo o contraseña incorrectos, o usuario inactivo.');
        }
        return;
      }

      if (this.rememberEmail()) {
        this.saveRememberedEmail(email);
      } else {
        this.clearRememberedEmail();
      }

      await this.router.navigateByUrl(this.auth.defaultRouteForRole());
    } finally {
      this.submitting.set(false);
    }
  }

  protected async submitPasswordReset(): Promise<void> {
    if (this.submitting()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);
    this.resetSentMessage.set(null);

    const trimmedEmail = this.resetForm.controls.email.value.trim().toLowerCase();
    this.resetForm.controls.email.setValue(trimmedEmail);

    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    try {
      const { error } = await this.auth.requestPasswordReset(trimmedEmail);
      if (error) {
        this.errorMessage.set(
          error === 'NETWORK_ERROR'
            ? 'Sin conexión con el servidor. Verifica tu internet e intenta de nuevo.'
            : 'No se pudo enviar el correo de recuperación. Verifica la dirección e intenta nuevamente.',
        );
        return;
      }
      this.resetSentMessage.set(
        `Si ${trimmedEmail} está registrado, recibirás un enlace para restablecer tu contraseña.`,
      );
    } finally {
      this.submitting.set(false);
    }
  }

  protected async loginWithDemoRole(role: StaffRole): Promise<void> {
    this.auth.signInDemoRole(role);
    await this.router.navigateByUrl(this.auth.defaultRouteForRole(role));
  }

  private buildShiftGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días, equipo';
    if (hour < 19) return 'Buenas tardes, equipo';
    return 'Buenas noches, equipo';
  }

  private buildTodayLabel(): string {
    try {
      const raw = new Intl.DateTimeFormat('es-VE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(new Date());
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    } catch {
      return '';
    }
  }

  private loadRememberedEmail(): string {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private saveRememberedEmail(email: string): void {
    try {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    } catch {
      // Ignorar
    }
  }

  private clearRememberedEmail(): void {
    try {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    } catch {
      // Ignorar
    }
  }
}
