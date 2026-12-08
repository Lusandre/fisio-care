import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSearch } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { AuthService, ROLE_LABELS, StaffRole } from '../../core/auth/auth.service';
import {
  ManagedUser,
  UserManagementService,
} from '../../services/user-management.service';
import {
  DeactivateUserDialogComponent,
  DeactivateUserDialogContext,
  DeactivateUserDialogResult,
} from './components/deactivate-user-dialog/deactivate-user-dialog.component';
import {
  UserFormDialogComponent,
  UserFormDialogContext,
  UserFormDialogResult,
} from './components/user-form-dialog/user-form-dialog.component';

const ALL_ROLES: readonly StaffRole[] = [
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
  imports: [
    FormsModule,
    HlmCardImports,
    HlmButton,
    HlmInput,
    HlmBadgeImports,
    HlmSelectImports,
    NgIcon,
  ],
  providers: [provideIcons({ lucidePlus, lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.component.html',
})
export class UsersComponent {
  protected readonly userService = inject(UserManagementService);
  protected readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);

  protected readonly allRoles = ALL_ROLES;
  protected readonly roleLabels = ROLE_LABELS;

  constructor() {
    void this.userService.refreshFromSupabase();
  }

  protected readonly searchQuery = signal('');
  protected readonly roleFilter = signal<StaffRole | 'all'>('all');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('active');

  protected readonly roleFilterItemToString = (val: StaffRole | 'all'): string =>
    val === 'all' ? 'Todos los roles' : (this.roleLabels[val] ?? val);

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

  protected onRoleFilterChange(next: StaffRole | 'all' | (StaffRole | 'all')[] | null | undefined): void {
    const resolved = Array.isArray(next) ? (next[0] ?? 'all') : (next ?? 'all');
    this.roleFilter.set(resolved);
  }

  protected countByRole(role: StaffRole): number {
    return this.userService.users().filter((u) => u.role === role).length;
  }

  protected roleBadgeClass(role: StaffRole): string {
    return ROLE_BADGE_CLASS[role];
  }

  protected openNewModal(): void {
    this.dialogService.open<UserFormDialogResult, UserFormDialogContext>(
      UserFormDialogComponent,
      {
        contentClass: 'sm:max-w-[480px]',
        context: {},
      },
    );
  }

  protected openEditModal(user: ManagedUser): void {
    this.dialogService.open<UserFormDialogResult, UserFormDialogContext>(
      UserFormDialogComponent,
      {
        contentClass: 'sm:max-w-[480px]',
        context: { user },
      },
    );
  }

  protected onToggleStatusClick(user: ManagedUser): void {
    if (user.isActive) {
      this.dialogService.open<DeactivateUserDialogResult, DeactivateUserDialogContext>(
        DeactivateUserDialogComponent,
        {
          contentClass: 'sm:max-w-[400px]',
          context: { user },
        },
      );
      return;
    }
    void this.userService.toggleUserActive(user.id);
  }
}
