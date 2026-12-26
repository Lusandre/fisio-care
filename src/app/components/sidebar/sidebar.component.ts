import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideActivity,
  lucideCalendar,
  lucideChevronLeft,
  lucideCoins,
  lucideFileText,
  lucideSettings,
  lucideShield,
  lucideUsers,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { ClinicStateService } from '../../services/clinic-state.service';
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
  imports: [RouterLink, RouterLinkActive, NgIcon, DecimalPipe],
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
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './sidebar.component.html',
})
export class SidebarComponent {
  protected readonly auth = inject(AuthService);
  protected readonly state = inject(ClinicStateService);
  private readonly stationService = inject(PhysioStationService);

  private readonly closeDrawerBtn = viewChild<ElementRef<HTMLButtonElement>>('closeDrawerBtn');

  readonly mobileOpen = input<boolean>(false);
  readonly closeMobile = output<void>();

  protected readonly collapsed = signal<boolean>(this.loadCollapsedState());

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
    effect(() => {
      if (this.mobileOpen()) {
        queueMicrotask(() => {
          this.closeDrawerBtn()?.nativeElement.focus();
        });
      }
    });
  }

  protected onEscape(): void {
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
      return false;
    } catch {
      return false;
    }
  }
}
