import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { ROLE_LABELS } from '../../../../core/auth/auth.service';
import {
  ManagedUser,
  UserManagementService,
} from '../../../../services/user-management.service';

export interface DeactivateUserDialogContext {
  user: ManagedUser;
}

export interface DeactivateUserDialogResult {
  confirmed: boolean;
}

@Component({
  selector: 'app-deactivate-user-dialog',
  imports: [HlmDialogImports, HlmButton, HlmSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './deactivate-user-dialog.component.html',
})
export class DeactivateUserDialogComponent {
  protected readonly userService = inject(UserManagementService);
  private readonly dialogRef = inject<BrnDialogRef<DeactivateUserDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<DeactivateUserDialogContext>();

  protected readonly roleLabels = ROLE_LABELS;

  protected cancel(): void {
    this.dialogRef.close({ confirmed: false });
  }

  protected async confirm(): Promise<void> {
    if (this.userService.saving()) return;
    await this.userService.toggleUserActive(this.ctx.user.id);
    this.dialogRef.close({ confirmed: true });
  }
}
