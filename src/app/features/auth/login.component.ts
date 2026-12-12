import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertCircle, lucideEye, lucideEyeOff, lucidePlus } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { environment } from '../../../environments/environment';
import { AuthService, StaffRole } from '../../core/auth/auth.service';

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
      lucidePlus,
      lucideEye,
      lucideEyeOff,
      lucideAlertCircle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly useSupabase = environment.useSupabase;
  protected readonly demoRoles = DEMO_ROLE_OPTIONS;

  protected readonly showPassword = signal(false);
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const { email, password } = this.loginForm.getRawValue();
      const { error } = await this.auth.signIn(email, password);
      if (error) {
        this.errorMessage.set('Credenciales inválidas o usuario inactivo.');
        return;
      }
      await this.router.navigateByUrl(this.auth.defaultRouteForRole());
    } finally {
      this.submitting.set(false);
    }
  }

  protected async loginWithDemoRole(role: StaffRole): Promise<void> {
    this.auth.signInDemoRole(role);
    await this.router.navigateByUrl(this.auth.defaultRouteForRole(role));
  }
}
