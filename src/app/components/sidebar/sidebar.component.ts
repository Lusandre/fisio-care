import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideCalendar,
  lucideCheck,
  lucideChevronLeft,
  lucideCoins,
  lucideFileText,
  lucidePencil,
  lucideRotateCcw,
  lucideSettings,
  lucideShield,
  lucideUsers,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { ClinicStateService } from '../../services/clinic-state.service';
import { DemoResetService } from '../../services/demo-reset.service';
import { PhysioStationService } from '../../services/physio-station.service';

export type NavSection = 'clinica' | 'gestion';

interface NavItem {
  label: string;
  route: string;
  description: string;
  icon:
    | 'lucideCalendar'
    | 'lucideUsers'
    | 'lucideActivity'
    | 'lucideWallet'
    | 'lucideFileText'
    | 'lucideShield'
    | 'lucideSettings';
  section: NavSection;
  badgeKey?: 'agenda' | 'station';
  allowedRoles: readonly StaffRole[];
}

interface NavSectionGroup {
  id: NavSection;
  label: string;
  items: NavItem[];
}

const SIDEBAR_COLLAPSED_KEY = 'fisiocare_sidebar_collapsed';

const SECTION_DEFINITIONS: readonly { id: NavSection; label: string }[] = [
  { id: 'clinica', label: 'CLÍNICA' },
  { id: 'gestion', label: 'GESTIÓN' },
];

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Agenda del Día',
    route: '/agenda',
    description: 'Citas y sala',
    icon: 'lucideCalendar',
    section: 'clinica',
    badgeKey: 'agenda',
    allowedRoles: ['admin', 'recepcion', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Estación En Sala',
    route: '/estacion',
    description: 'Camillas, evolución y rutina',
    icon: 'lucideActivity',
    section: 'clinica',
    badgeKey: 'station',
    allowedRoles: ['admin', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Pacientes e Historias',
    route: '/pacientes',
    description: 'Fichas, historias y evolución',
    icon: 'lucideUsers',
    section: 'clinica',
    allowedRoles: ['admin', 'recepcion', 'fisioterapeuta', 'pasante'],
  },
  {
    label: 'Caja Multimoneda',
    route: '/caja',
    description: 'Cobros USD / Bs',
    icon: 'lucideWallet',
    section: 'gestion',
    allowedRoles: ['admin', 'recepcion'],
  },
  {
    label: 'Presupuestos',
    route: '/presupuestos',
    description: 'Planes y cotizaciones',
    icon: 'lucideFileText',
    section: 'gestion',
    allowedRoles: ['admin', 'recepcion', 'fisioterapeuta'],
  },
  {
    label: 'Usuarios',
    route: '/usuarios',
    description: 'Personal y roles',
    icon: 'lucideShield',
    section: 'gestion',
    allowedRoles: ['admin'],
  },
  {
    label: 'Configuración',
    route: '/configuracion',
    description: 'Mensajes y catálogos',
    icon: 'lucideSettings',
    section: 'gestion',
    allowedRoles: ['admin', 'recepcion'],
  },
];

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, ReactiveFormsModule, NgIcon, DecimalPipe],
  providers: [
    provideIcons({
      lucideCalendar,
      lucideActivity,
      lucideUsers,
      lucideFileText,
      lucideWallet,
      lucideShield,
      lucideSettings,
      lucideChevronLeft,
      lucideCoins,
      lucideRotateCcw,
      lucideX,
      lucidePencil,
      lucideCheck,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './sidebar.component.html',
})
export class SidebarComponent {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly state = inject(ClinicStateService);
  private readonly stationService = inject(PhysioStationService);
  private readonly demoReset = inject(DemoResetService);

  readonly mobileOpen = input<boolean>(false);
  readonly closeMobile = output<void>();

  protected readonly collapsed = signal<boolean>(this.loadCollapsedState());
  protected readonly editingBcv = signal(false);
  protected readonly bcvControl = new FormControl<number | null>(null, {
    validators: [Validators.required, Validators.min(0.01)],
  });

  protected readonly confirmingReset = signal(false);
  protected readonly justReset = signal(false);

  private confirmTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private resetTimeoutId: ReturnType<typeof setTimeout> | null = null;

  protected readonly canEditBcv = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion';
  });

  protected readonly todayPendingCount = computed(
    () =>
      this.state
        .appointments()
        .filter((a) => a.date === this.state.todayIso && a.status === 'Pendiente').length,
  );

  protected readonly activeStationCount = computed(
    () => this.stationService.patients().filter((p) => p.queueStatus === 'En camilla').length,
  );

  protected readonly visibleSections = computed<NavSectionGroup[]>(() => {
    const role = this.auth.role();
    if (!role) return [];
    const allowed = NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
    return SECTION_DEFINITIONS.map((sec) => ({
      id: sec.id,
      label: sec.label,
      items: allowed.filter((item) => item.section === sec.id),
    })).filter((group) => group.items.length > 0);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearResetTimers();
    });
  }

  protected onEscape(): void {
    if (this.editingBcv()) {
      this.cancelEditingBcv();
      return;
    }
    if (this.mobileOpen()) {
      this.closeMobile.emit();
    }
  }

  protected toggleCollapse(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
    } catch {
      // Ignorar errores de almacenamiento en entornos restringidos
    }
  }

  private loadCollapsedState(): boolean {
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved !== null) {
        return saved === 'true';
      }
      if (typeof window !== 'undefined') {
        return window.innerWidth >= 1024 && window.innerWidth < 1280;
      }
      return false;
    } catch {
      return false;
    }
  }

  protected startEditingBcv(): void {
    if (!this.canEditBcv()) return;
    this.bcvControl.setValue(this.state.bcvRate());
    this.editingBcv.set(true);
  }

  protected cancelEditingBcv(): void {
    this.editingBcv.set(false);
  }

  protected saveBcvRate(): void {
    if (this.bcvControl.invalid) return;
    const value = Number(this.bcvControl.value);
    if (!Number.isFinite(value) || value <= 0) return;
    void this.state.updateManualBcvRate(value);
    this.editingBcv.set(false);
  }

  protected handleReset(): void {
    if (!this.confirmingReset()) {
      this.confirmingReset.set(true);
      this.clearConfirmTimer();
      this.confirmTimeoutId = setTimeout(() => {
        this.confirmingReset.set(false);
      }, 3000);
      return;
    }

    this.clearConfirmTimer();
    this.confirmingReset.set(false);
    this.demoReset.resetAll();
    this.justReset.set(true);

    if (this.resetTimeoutId) {
      clearTimeout(this.resetTimeoutId);
    }
    this.resetTimeoutId = setTimeout(() => {
      this.justReset.set(false);
    }, 2000);
  }

  private clearConfirmTimer(): void {
    if (this.confirmTimeoutId) {
      clearTimeout(this.confirmTimeoutId);
      this.confirmTimeoutId = null;
    }
  }

  private clearResetTimers(): void {
    this.clearConfirmTimer();
    if (this.resetTimeoutId) {
      clearTimeout(this.resetTimeoutId);
      this.resetTimeoutId = null;
    }
  }
}
