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
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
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
  imports: [FormsModule, ReactiveFormsModule, HlmNativeSelectImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.component.html',
})
export class UsersComponent {
  protected readonly userService = inject(UserManagementService);
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  protected readonly allRoles = ALL_ROLES;
  protected readonly roleLabels = ROLE_LABELS;

  constructor() {
    void this.userService.refreshFromSupabase();
  }

  protected readonly searchQuery = signal('');
  protected readonly roleFilter = signal<StaffRole | 'all'>('all');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('active');
  protected readonly showUserModal = signal(false);
  protected readonly editingUserId = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly pendingDeactivateUser = signal<ManagedUser | null>(null);
  protected readonly formError = signal<string | null>(null);

  protected readonly userForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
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

  protected onRoleFilterChange(next: string | undefined | null): void {
    const val = (next ?? 'all') as StaffRole | 'all';
    this.roleFilter.set(val);
  }

  protected countByRole(role: StaffRole): number {
    return this.userService.users().filter((u) => u.role === role).length;
  }

  protected roleBadgeClass(role: StaffRole): string {
    return ROLE_BADGE_CLASS[role];
  }

  protected openNewModal(): void {
    this.formError.set(null);
    this.editingUserId.set(null);
    this.showPassword.set(false);
    this.userForm.controls.password.setValidators([
      Validators.required,
      Validators.minLength(6),
    ]);
    this.userForm.controls.password.updateValueAndValidity();
    this.userForm.reset({
      fullName: '',
      email: '',
      password: '',
      role: 'fisioterapeuta',
      specialty: '',
    });
    this.showUserModal.set(true);
  }

  protected openEditModal(user: ManagedUser): void {
    this.formError.set(null);
    this.editingUserId.set(user.id);
    this.showPassword.set(false);
    this.userForm.controls.password.setValidators([Validators.minLength(6)]);
    this.userForm.controls.password.updateValueAndValidity();
    this.userForm.reset({
      fullName: user.fullName,
      email: user.email,
      password: '',
      role: user.role,
      specialty: user.specialty ?? '',
    });
    this.showUserModal.set(true);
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

  protected async submitUserForm(): Promise<void> {
    if (this.userForm.invalid || this.userService.saving()) return;
    this.formError.set(null);
    const raw = this.userForm.getRawValue();
    const editId = this.editingUserId();

    const { error } = editId
      ? await this.userService.updateUser(editId, raw)
      : await this.userService.createUser(raw);

    if (error) {
      this.formError.set(error);
      return;
    }
    this.showUserModal.set(false);
  }
}
