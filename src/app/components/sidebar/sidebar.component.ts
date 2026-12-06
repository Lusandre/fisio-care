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
  templateUrl: './sidebar.component.html',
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
