import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService, StaffRole } from '../../core/auth/auth.service';

interface DemoRoleOption {
  role: StaffRole;
  title: string;
  subtitle: string;
}

const DEMO_ROLE_OPTIONS: DemoRoleOption[] = [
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
  imports: [ReactiveFormsModule],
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
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  protected async submit(): Promise<void> {
    if (this.loginForm.invalid || this.submitting()) return;
    this.errorMessage.set(null);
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
