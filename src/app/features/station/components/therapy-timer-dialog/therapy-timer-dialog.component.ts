import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideClock, lucidePlus } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { TherapyOption } from '../../../../models/station.models';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';

export interface TherapyTimerDialogContext {
  option: TherapyOption;
  patientName: string;
  stationLabel: string;
  defaultZone: string;
}

export interface TherapyTimerDialogResult {
  confirmed: boolean;
  zone: string;
  parameters: string;
  enableTimer: boolean;
  durationMinutes: number;
}

function parseMinutesFromHint(hint: string): number | null {
  const match = /(\d+)\s*min/i.exec(hint ?? '');
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

@Component({
  selector: 'app-therapy-timer-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmSwitch,
    HlmButton,
    HlmBadgeImports,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideClock,
      lucideBell,
      lucidePlus,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './therapy-timer-dialog.component.html',
})
export class TherapyTimerDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly timerService = inject(TherapyTimerService);
  private readonly dialogRef = inject<BrnDialogRef<TherapyTimerDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<TherapyTimerDialogContext>();

  private readonly suggestedMinutes = parseMinutesFromHint(this.ctx.option.defaultParamHint);
  protected readonly quickMinutes = [5, 8, 10, 12, 15, 20, 25, 30];
  protected readonly submitted = signal(false);
  protected readonly notificationPermission = this.timerService.getNotificationPermission();

  protected readonly form = this.fb.nonNullable.group({
    zone: [this.ctx.defaultZone || 'Zona tratada', [Validators.maxLength(100)]],
    parameters: [this.ctx.option.defaultParamHint || '', [Validators.maxLength(120)]],
    enableTimer: [this.suggestedMinutes !== null],
    durationMinutes: [
      this.suggestedMinutes ?? 15,
      [Validators.required, Validators.min(1), Validators.max(180)],
    ],
  });

  protected selectQuickMinutes(mins: number): void {
    this.form.controls.enableTimer.setValue(true);
    this.form.controls.durationMinutes.setValue(mins);
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();

    const raw = this.form.getRawValue();
    if (raw.enableTimer && this.form.controls.durationMinutes.invalid) {
      return;
    }

    if (raw.enableTimer) {
      await this.timerService.requestNotificationPermission();
    }

    this.dialogRef.close({
      confirmed: true,
      zone: raw.zone.trim() || this.ctx.defaultZone || 'Zona tratada',
      parameters: raw.parameters.trim(),
      enableTimer: raw.enableTimer,
      durationMinutes: Math.max(1, Math.min(180, Math.round(Number(raw.durationMinutes) || 15))),
    });
  }

  protected cancel(): void {
    this.dialogRef.close({
      confirmed: false,
      zone: '',
      parameters: '',
      enableTimer: false,
      durationMinutes: 0,
    });
  }
}
