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
  template: `
    <div class="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div class="w-full max-w-md space-y-6">
        <!-- Brand Header -->
        <div class="text-center">
          <div
            class="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#0F766E] text-white shadow-sm"
            aria-hidden="true"
          >
            <svg class="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </div>
          <h1 class="mt-3 text-2xl font-bold tracking-tight text-slate-900">FisioCare</h1>
          <p class="mt-1 text-sm text-slate-500">
            Sistema de Gestión y Control Clínico
          </p>
        </div>

        <!-- Login Card -->
        <section
          aria-label="Iniciar sesión"
          class="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <form [formGroup]="loginForm" (ngSubmit)="submit()" class="space-y-4">
            <div>
              <label for="login-email" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Correo electrónico
              </label>
              <input
                id="login-email"
                type="email"
                formControlName="email"
                autocomplete="email"
                placeholder="nombre@fisiocare.com"
                class="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label for="login-password" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Contraseña
              </label>
              <div class="relative">
                <input
                  id="login-password"
                  [type]="showPassword() ? 'text' : 'password'"
                  formControlName="password"
                  autocomplete="current-password"
                  placeholder="••••••••"
                  class="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pr-16 pl-3.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <button
                  type="button"
                  (click)="showPassword.update((v) => !v)"
                  class="absolute inset-y-0 right-2 my-auto h-8 rounded-lg px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {{ showPassword() ? 'Ocultar' : 'Ver' }}
                </button>
              </div>
            </div>

            @if (errorMessage()) {
              <div
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {{ errorMessage() }}
              </div>
            }

            <button
              type="submit"
              [disabled]="loginForm.invalid || submitting()"
              class="min-h-11 w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              @if (submitting()) {
                Verificando credenciales...
              } @else {
                Iniciar Sesión
              }
            </button>
          </form>

          <!-- Botones rápidos de prueba cuando useSupabase === false -->
          @if (!useSupabase) {
            <div class="mt-6 border-t border-slate-200 pt-5">
              <p class="text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Accesos rápidos de prueba por rol
              </p>

              <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                @for (opt of demoRoles; track opt.role) {
                  <button
                    type="button"
                    (click)="loginWithDemoRole(opt.role)"
                    class="min-h-11 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left transition-colors hover:border-[#0F766E] hover:bg-teal-50/60"
                  >
                    <p class="text-xs font-bold text-slate-900">{{ opt.title }}</p>
                    <p class="text-[11px] text-slate-500">{{ opt.subtitle }}</p>
                  </button>
                }
              </div>
            </div>
          }
        </section>
      </div>
    </div>
  `,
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
