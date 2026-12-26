import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertTriangle, lucideCheckCircle2, lucideSparkles } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { AppliedTherapy, MobilityLevel } from '../../../../models/station.models';

export interface FinishSessionConfirmDialogContext {
  stationShortLabel: string;
  patientName: string;
  painScale: number;
  mobilityLevel: MobilityLevel;
  appliedTherapiesCount: number;
  plusTherapies: readonly AppliedTherapy[];
  hasRunningTimers: boolean;
}

export interface FinishSessionConfirmDialogResult {
  confirmed: boolean;
}

@Component({
  selector: 'app-finish-session-confirm-dialog',
  imports: [HlmDialogImports, HlmButton, HlmBadgeImports, NgIcon],
  providers: [
    provideIcons({
      lucideCheckCircle2,
      lucideAlertTriangle,
      lucideSparkles,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finish-session-confirm-dialog.component.html',
})
export class FinishSessionConfirmDialogComponent {
  protected readonly ctx = injectBrnDialogContext<FinishSessionConfirmDialogContext>();
  private readonly dialogRef =
    inject<BrnDialogRef<FinishSessionConfirmDialogResult>>(BrnDialogRef);

  protected evaBadgeClass(): string {
    const eva = this.ctx.painScale;
    if (eva >= 7) {
      return 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200';
    }
    if (eva >= 4) {
      return 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
    }
    return 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200';
  }

  protected cancel(): void {
    this.dialogRef.close({ confirmed: false });
  }

  protected confirm(): void {
    this.dialogRef.close({ confirmed: true });
  }
}
