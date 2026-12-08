import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertCircle, lucideEye, lucideEyeOff } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { ROLE_LABELS, StaffRole } from '../../../../core/auth/auth.service';
import {
  ManagedUser,
  UserManagementService,
} from '../../../../services/user-management.service';

export interface UserFormDialogContext {
  user?: ManagedUser;
}

export interface UserFormDialogResult {
  saved: boolean;
}

const ALL_ROLES: readonly StaffRole[] = [
  'admin',
  'recepcion',
  'fisioterapeuta',
  'pasante',
];

@Component({
  selector: 'app-user-form-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmButton,
    HlmSpinner,
    NgIcon,
  ],
  providers: [provideIcons({ lucideEye, lucideEyeOff, lucideAlertCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-form-dialog.component.html',
})
export class UserFormDialogComponent {
  protected readonly userService = inject(UserManagementService);
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject<BrnDialogRef<UserFormDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<UserFormDialogContext>();

  protected readonly allRoles = ALL_ROLES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly isEditMode = Boolean(this.ctx.user);

  protected readonly showPassword = signal(false);
  protected readonly submitted = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly userForm = this.fb.nonNullable.group({
    fullName: [
      this.ctx.user?.fullName ?? '',
      [Validators.required, Validators.minLength(3)],
    ],
    email: [
      this.ctx.user?.email ?? '',
      [Validators.required, Validators.email],
    ],
    password: [
      '',
      this.ctx.user
        ? [Validators.minLength(6)]
        : [Validators.required, Validators.minLength(6)],
    ],
    role: [
      (this.ctx.user?.role ?? 'fisioterapeuta') as StaffRole,
      Validators.required,
    ],
    specialty: [this.ctx.user?.specialty ?? ''],
  });

  protected readonly roleItemToString = (role: StaffRole): string =>
    this.roleLabels[role] ?? role;

  protected onRoleChange(value: StaffRole | StaffRole[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved) {
      this.userForm.controls.role.setValue(resolved);
      this.userForm.controls.role.markAsTouched();
    }
  }

  protected showError(controlName: 'fullName' | 'email' | 'password' | 'role'): boolean {
    const ctrl = this.userForm.controls[controlName];
    return ctrl.invalid && (ctrl.touched || this.submitted());
  }

  protected cancel(): void {
    this.dialogRef.close({ saved: false });
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.formError.set(null);
    this.userForm.markAllAsTouched();

    if (this.userForm.invalid || this.userService.saving()) {
      return;
    }

    const raw = this.userForm.getRawValue();
    const { error } = this.ctx.user
      ? await this.userService.updateUser(this.ctx.user.id, raw)
      : await this.userService.createUser(raw);

    if (error) {
      this.formError.set(error);
      return;
    }

    this.dialogRef.close({ saved: true });
  }
}
