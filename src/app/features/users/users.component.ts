import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { AuthService, ROLE_LABELS, StaffRole } from '../../core/auth/auth.service';
import {
  ManagedUser,
  UserManagementService,
} from '../../services/user-management.service';

const ALL_ROLES: StaffRole[] = [
  'admin',
  'recepcion',
  'fisioterapeuta',
  'pasante',
];

const ROLE_BADGE_CLASS: Record<StaffRole, string> = {
  admin: 'bg-purple-50 text-purple-800 border-purple-200',
  recepcion: 'bg-sky-50 text-sky-800 border-sky-200',
  fisioterapeuta: 'bg-teal-50 text-[#0F766E] border-teal-200',
  pasante: 'bg-amber-50 text-amber-800 border-amber-200',
};

@Component({
  selector: 'app-users',
  imports: [FormsModule, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            Administrador de Usuarios
          </h1>
          <p class="text-sm text-slate-500">
            Gestión de personal clínico, recepción, pasantes y permisos de acceso
          </p>
        </div>

        <button
          type="button"
          (click)="openNewModal()"
          class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800"
        >
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Nuevo Usuario
        </button>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Total personal</p>
          <p class="mt-1 text-xl font-bold text-slate-900">{{ userService.users().length }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Usuarios activos</p>
          <p class="mt-1 text-xl font-bold text-emerald-700">{{ userService.activeCount() }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Fisioterapeutas</p>
          <p class="mt-1 text-xl font-bold text-[#0F766E]">{{ countByRole('fisioterapeuta') }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Pasantes</p>
          <p class="mt-1 text-xl font-bold text-amber-700">{{ countByRole('pasante') }}</p>
        </div>
      </div>

      <!-- Filtros -->
      <section class="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div class="relative w-full md:max-w-xs">
            <label for="user-search" class="sr-only">Buscar usuario</label>
            <input
              id="user-search"
              type="search"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              placeholder="Buscar por nombre o correo..."
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div class="flex items-center gap-1.5" role="group" aria-label="Filtrar por estado">
            <span class="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Estado:</span>
            <button
              type="button"
              (click)="statusFilter.set('all')"
              [class]="
                statusFilter() === 'all'
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              "
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              Todos
            </button>
            <button
              type="button"
              (click)="statusFilter.set('active')"
              [class]="
                statusFilter() === 'active'
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              "
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              Activos
            </button>
            <button
              type="button"
              (click)="statusFilter.set('inactive')"
              [class]="
                statusFilter() === 'inactive'
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              "
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              Inactivos
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span class="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Rol:</span>
          <button
            type="button"
            (click)="roleFilter.set('all')"
            [class]="
              roleFilter() === 'all'
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            "
            class="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
          >
            Todos
          </button>
          @for (r of allRoles; track r) {
            <button
              type="button"
              (click)="roleFilter.set(r)"
              [class]="
                roleFilter() === r
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              "
              class="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              {{ roleLabels[r] }}
            </button>
          }
        </div>
      </section>

      <!-- Tabla de Usuarios -->
      <section class="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left text-sm">
            <thead>
              <tr class="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th class="px-5 py-3">Personal</th>
                <th class="px-4 py-3">Especialidad / Área</th>
                <th class="px-4 py-3">Rol asignado</th>
                <th class="px-4 py-3">Estado</th>
                <th class="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (user of filteredUsers(); track user.id) {
                @let isSelf = auth.profile()?.id === user.id;
                <tr class="hover:bg-slate-50/60">
                  <td class="px-5 py-3.5">
                    <div class="flex items-center gap-3">
                      <div class="flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-[#0F766E] border border-teal-200">
                        {{ user.avatarInitials }}
                      </div>
                      <div>
                        <p class="font-semibold text-slate-900">
                          {{ user.fullName }}
                          @if (isSelf) {
                            <span class="ml-1 text-[11px] font-medium text-[#0F766E]">(Tú)</span>
                          }
                        </p>
                        <p class="text-xs text-slate-500">{{ user.email }}</p>
                      </div>
                    </div>
                  </td>

                  <td class="px-4 py-3.5 text-xs text-slate-600">
                    {{ user.specialty ?? 'General' }}
                  </td>

                  <td class="px-4 py-3.5">
                    <div class="flex items-center gap-2">
                      <label [for]="'role-' + user.id" class="sr-only">Rol de {{ user.fullName }}</label>
                      <select
                        [id]="'role-' + user.id"
                        [ngModel]="user.role"
                        (ngModelChange)="onRoleChange(user.id, $event)"
                        [disabled]="isSelf"
                        class="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        @for (r of allRoles; track r) {
                          <option [value]="r">{{ roleLabels[r] }}</option>
                        }
                      </select>
                      <span
                        [class]="roleBadgeClass(user.role)"
                        class="hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold xl:inline-block"
                      >
                        {{ roleLabels[user.role] }}
                      </span>
                    </div>
                  </td>

                  <td class="px-4 py-3.5">
                    @if (user.isActive) {
                      <span class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        <span class="size-1.5 rounded-full bg-emerald-600" aria-hidden="true"></span>
                        Activo
                      </span>
                    } @else {
                      <span class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        Inactivo
                      </span>
                    }
                  </td>

                  <td class="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      [disabled]="isSelf"
                      (click)="onToggleStatusClick(user)"
                      class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {{ user.isActive ? 'Desactivar' : 'Reactivar' }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="px-5 py-8 text-center text-xs text-slate-400">
                    No se encontraron usuarios con los filtros actuales.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Modal Confirmar Desactivación -->
    @if (pendingDeactivateUser(); as target) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-deactivate-title"
      >
        <div class="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
          <div>
            <h2 id="confirm-deactivate-title" class="text-base font-bold text-slate-900">
              ¿Desactivar usuario?
            </h2>
            <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
              Estás a punto de desactivar a <strong>{{ target.fullName }}</strong>
              ({{ roleLabels[target.role] }}). No podrá iniciar sesión hasta que lo reactives.
            </p>
          </div>

          <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              (click)="pendingDeactivateUser.set(null)"
              class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              (click)="confirmDeactivate()"
              class="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Sí, desactivar
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal Nuevo Usuario -->
    @if (showNewModal()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-user-title"
      >
        <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 id="new-user-title" class="text-lg font-bold text-slate-900">Nuevo Usuario</h2>
              <p class="text-xs text-slate-500">Registrar miembro del equipo clínico o administrativo</p>
            </div>
            <button
              type="button"
              (click)="showNewModal.set(false)"
              class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              aria-label="Cerrar modal"
            >
              ✕
            </button>
          </div>

          <form [formGroup]="newUserForm" (ngSubmit)="submitNewUser()" class="space-y-4 p-6">
            <div>
              <label for="nu-name" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Nombre completo
              </label>
              <input
                id="nu-name"
                type="text"
                formControlName="fullName"
                placeholder="Ej. Lic. Gabriela Paredes"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label for="nu-email" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Correo electrónico
              </label>
              <input
                id="nu-email"
                type="email"
                formControlName="email"
                placeholder="gabriela@fisiocare.com"
                class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for="nu-role" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Rol
                </label>
                <select
                  id="nu-role"
                  formControlName="role"
                  class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                >
                  @for (r of allRoles; track r) {
                    <option [value]="r">{{ roleLabels[r] }}</option>
                  }
                </select>
              </div>

              <div>
                <label for="nu-spec" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Especialidad / Área
                </label>
                <input
                  id="nu-spec"
                  type="text"
                  formControlName="specialty"
                  placeholder="Ej. Pediátrica / Recepción"
                  class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            @if (formError()) {
              <p role="alert" class="text-xs font-medium text-rose-700">{{ formError() }}</p>
            }

            <div class="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                (click)="showNewModal.set(false)"
                class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                [disabled]="newUserForm.invalid"
                class="rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Guardar Usuario
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class UsersComponent {
  protected readonly userService = inject(UserManagementService);
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly allRoles = ALL_ROLES;
  protected readonly roleLabels = ROLE_LABELS;

  protected readonly searchQuery = signal('');
  protected readonly roleFilter = signal<StaffRole | 'all'>('all');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  protected readonly showNewModal = signal(false);
  protected readonly pendingDeactivateUser = signal<ManagedUser | null>(null);
  protected readonly formError = signal<string | null>(null);

  protected readonly newUserForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['fisioterapeuta' as StaffRole, Validators.required],
    specialty: [''],
  });

  protected readonly filteredUsers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const role = this.roleFilter();
    const status = this.statusFilter();

    return this.userService.users().filter((u) => {
      const matchesRole = role === 'all' || u.role === role;
      const matchesStatus =
        status === 'all' ||
        (status === 'active' && u.isActive) ||
        (status === 'inactive' && !u.isActive);
      const matchesQuery =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.specialty ?? '').toLowerCase().includes(q);
      return matchesRole && matchesStatus && matchesQuery;
    });
  });

  protected countByRole(role: StaffRole): number {
    return this.userService.users().filter((u) => u.role === role).length;
  }

  protected roleBadgeClass(role: StaffRole): string {
    return ROLE_BADGE_CLASS[role];
  }

  protected openNewModal(): void {
    this.formError.set(null);
    this.newUserForm.reset({
      fullName: '',
      email: '',
      role: 'fisioterapeuta',
      specialty: '',
    });
    this.showNewModal.set(true);
  }

  protected async onRoleChange(userId: string, role: StaffRole): Promise<void> {
    await this.userService.updateUserRole(userId, role);
  }

  protected onToggleStatusClick(user: ManagedUser): void {
    if (user.isActive) {
      this.pendingDeactivateUser.set(user);
      return;
    }
    void this.userService.toggleUserActive(user.id);
  }

  protected async confirmDeactivate(): Promise<void> {
    const target = this.pendingDeactivateUser();
    if (!target) return;
    await this.userService.toggleUserActive(target.id);
    this.pendingDeactivateUser.set(null);
  }

  protected async submitNewUser(): Promise<void> {
    if (this.newUserForm.invalid) return;
    this.formError.set(null);
    const { error } = await this.userService.createUser(
      this.newUserForm.getRawValue(),
    );
    if (error) {
      this.formError.set(error);
      return;
    }
    this.showNewModal.set(false);
  }
}
