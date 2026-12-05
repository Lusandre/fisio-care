import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { UserManagementService } from '../../services/user-management.service';

interface NavItem {
  label: string;
  route: string;
  description: string;
  icon: 'calendar' | 'users' | 'activity' | 'wallet' | 'shield';
  allowedRoles: readonly StaffRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Agenda del Día',
    route: '/agenda',
    description: 'Citas y sala',
    icon: 'calendar',
    allowedRoles: ['admin', 'recepcion', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Estación En Sala',
    route: '/estacion',
    description: 'Camillas, evolución y rutina',
    icon: 'activity',
    allowedRoles: ['admin', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Pacientes e Historias',
    route: '/pacientes',
    description: 'Fichas, historias y evolución',
    icon: 'users',
    allowedRoles: ['admin', 'recepcion', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Caja Multimoneda',
    route: '/caja',
    description: 'Cobros USD / Bs',
    icon: 'wallet',
    allowedRoles: ['admin', 'recepcion'],
  },
  {
    label: 'Usuarios',
    route: '/usuarios',
    description: 'Personal y roles',
    icon: 'shield',
    allowedRoles: ['admin'],
  },
];

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mobileOpen()) {
      <div
        class="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
        aria-hidden="true"
        (click)="closeMobile.emit()"
      ></div>
    }

    <aside
      [class.translate-x-0]="mobileOpen()"
      [class.-translate-x-full]="!mobileOpen()"
      aria-label="Navegación principal"
      class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:static lg:translate-x-0"
    >
      <!-- Brand -->
      <div class="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <div class="flex items-center gap-2.5">
          <div
            class="flex size-9 items-center justify-center rounded-lg bg-[#0F766E] text-white shadow-xs"
            aria-hidden="true"
          >
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </div>
          <div>
            <p class="text-sm font-bold tracking-tight text-slate-900">FisioCare</p>
            <p class="text-[11px] font-medium text-teal-700">Control Clínico</p>
          </div>
        </div>
        <button
          type="button"
          class="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
          aria-label="Cerrar menú lateral"
          (click)="closeMobile.emit()"
        >
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Navigation (filtrada por rol) -->
      <nav class="flex-1 space-y-1 p-3">
        @for (item of visibleNavItems(); track item.route) {
          <a
            [routerLink]="item.route"
            routerLinkActive="bg-teal-50 text-[#0F766E] border-teal-200"
            (click)="closeMobile.emit()"
            class="group flex items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <span class="shrink-0 text-slate-400 group-hover:text-slate-600">
              @switch (item.icon) {
                @case ('calendar') {
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                }
                @case ('users') {
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                }
                @case ('activity') {
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3 12h4l3-7 4 14 3-7h4" />
                  </svg>
                }
                @case ('wallet') {
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <path d="M2 10h20M16 14h2" />
                  </svg>
                }
                @case ('shield') {
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
                  </svg>
                }
              }
            </span>
            <div class="min-w-0">
              <p class="truncate leading-tight">{{ item.label }}</p>
              <p class="truncate text-[11px] font-normal text-slate-500">{{ item.description }}</p>
            </div>
          </a>
        }
      </nav>

      <!-- Footer: Usuario + Tasa BCV + Reset + Cerrar sesión -->
      <div class="border-t border-slate-200 p-3 space-y-2.5">
        @if (auth.profile(); as prof) {
          <div class="flex items-center gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
            <div class="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-xs font-bold text-white">
              {{ prof.avatarInitials }}
            </div>
            <div class="min-w-0 flex-1">
              <p class="truncate text-xs font-semibold text-slate-900">{{ prof.fullName }}</p>
              <p class="truncate text-[11px] font-medium text-[#0F766E]">{{ auth.roleLabel() }}</p>
            </div>
          </div>
        }

        <div class="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-medium text-slate-600">Tasa BCV</span>
            <span class="font-semibold text-[#0F766E]">{{ state.bcvRate() }} Bs/$</span>
          </div>
        </div>

        <button
          type="button"
          (click)="handleReset()"
          class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800"
        >
          <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5" />
          </svg>
          @if (justReset()) {
            Datos restaurados
          } @else {
            Reiniciar datos de demo
          }
        </button>

        <button
          type="button"
          (click)="auth.signOut()"
          class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  `,
})
export class SidebarComponent {
  protected readonly auth = inject(AuthService);
  protected readonly state = inject(ClinicStateService);
  private readonly stationService = inject(PhysioStationService);
  private readonly userService = inject(UserManagementService);
  private readonly historiesService = inject(MedicalHistoriesService);

  readonly mobileOpen = input<boolean>(false);
  readonly closeMobile = output<void>();

  protected readonly justReset = signal(false);

  protected readonly visibleNavItems = computed(() => {
    const role = this.auth.role();
    if (!role) return [];
    return NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
  });

  protected handleReset(): void {
    this.state.resetDemoData();
    this.stationService.resetDemo();
    this.userService.resetDemoUsers();
    this.historiesService.resetDemoHistories();
    this.justReset.set(true);
    setTimeout(() => this.justReset.set(false), 2000);
  }
}
