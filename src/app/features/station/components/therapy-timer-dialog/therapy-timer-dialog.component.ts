import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideCheck, lucideClock, lucidePlus } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { TherapyOption } from '../../../../models/station.models';
import { TherapyTimer, TherapyTimerService } from '../../../../services/therapy-timer.service';
import {
  formatStructuredParameters,
  getDefaultParamValues,
  getParamFieldsForTherapy,
} from '../../station-therapy-params';

export interface TherapyTimerDialogContext {
  option: TherapyOption;
  patientName: string;
  stationLabel: string;
  defaultZone: string;
  isEditing?: boolean;
  existingParamValues?: Record<string, string>;
  existingExtraNote?: string;
  existingTimer?: TherapyTimer | null;
  forceEnableTimer?: boolean;
}

export interface TherapyTimerDialogResult {
  confirmed: boolean;
  zone: string;
  parameters: string;
  paramValues: Record<string, string>;
  extraNote: string;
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
    HlmSpinner,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideClock,
      lucideBell,
      lucidePlus,
      lucideCheck,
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
  protected readonly submitting = signal(false);
  protected readonly notificationPermission = this.timerService.getNotificationPermission();

  protected readonly paramFields = getParamFieldsForTherapy(this.ctx.option.id);
  protected readonly paramValues = signal<Record<string, string>>({
    ...getDefaultParamValues(this.ctx.option.id),
    ...(this.ctx.existingParamValues ?? {}),
  });

  private readonly initialEnableTimer =
    this.ctx.forceEnableTimer === true
      ? true
      : this.ctx.isEditing
        ? Boolean(this.ctx.existingTimer)
        : this.suggestedMinutes !== null;

  private readonly initialDurationMinutes =
    this.ctx.existingTimer?.durationMinutes ?? this.suggestedMinutes ?? 15;

  protected readonly form = this.fb.nonNullable.group({
    zone: [this.ctx.defaultZone || 'Zona tratada', [Validators.maxLength(100)]],
    extraNote: [this.ctx.existingExtraNote ?? '', [Validators.maxLength(80)]],
    enableTimer: [this.initialEnableTimer],
    durationMinutes: [
      this.initialDurationMinutes,
      [Validators.required, Validators.min(1), Validators.max(180)],
    ],
  });

  protected readonly enableTimerValue = toSignal(this.form.controls.enableTimer.valueChanges, {
    initialValue: this.form.controls.enableTimer.value,
  });
  protected readonly durationMinutesValue = toSignal(
    this.form.controls.durationMinutes.valueChanges,
    { initialValue: this.form.controls.durationMinutes.value },
  );
  private readonly extraNoteValue = toSignal(this.form.controls.extraNote.valueChanges, {
    initialValue: this.form.controls.extraNote.value,
  });

  protected readonly formattedPreview = computed(() => {
    const mins = this.enableTimerValue() ? Number(this.durationMinutesValue()) || null : null;
    return formatStructuredParameters(
      this.ctx.option.id,
      this.paramValues(),
      mins,
      this.extraNoteValue(),
    );
  });

  protected setParamValue(key: string, value: string): void {
    this.paramValues.update((current) => ({ ...current, [key]: value }));
  }

  protected onNumberParamInput(key: string, event: Event): void {
    const val = (event.target as HTMLInputElement | null)?.value ?? '';
    this.setParamValue(key, val);
  }

  protected selectQuickMinutes(mins: number): void {
    this.form.controls.enableTimer.setValue(true);
    this.form.controls.durationMinutes.setValue(mins);
  }

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.submitted.set(true);
    this.form.markAllAsTouched();

    const raw = this.form.getRawValue();
    if (
      this.form.controls.zone.invalid ||
      this.form.controls.extraNote.invalid ||
      (raw.enableTimer && this.form.controls.durationMinutes.invalid)
    ) {
      return;
    }

    this.submitting.set(true);
    try {
      if (raw.enableTimer) {
        await this.timerService.requestNotificationPermission();
      }

      const durationMinutes = Math.max(
        1,
        Math.min(180, Math.round(Number(raw.durationMinutes) || 15)),
      );
      const paramValues = { ...this.paramValues() };
      const extraNote = raw.extraNote.trim();
      const parameters = formatStructuredParameters(
        this.ctx.option.id,
        paramValues,
        raw.enableTimer ? durationMinutes : null,
        extraNote,
      );

      this.dialogRef.close({
        confirmed: true,
        zone: raw.zone.trim() || this.ctx.defaultZone || 'Zona tratada',
        parameters,
        paramValues,
        extraNote,
        enableTimer: raw.enableTimer,
        durationMinutes,
      });
    } finally {
      this.submitting.set(false);
    }
  }

  protected cancel(): void {
    if (this.submitting()) return;
    this.dialogRef.close({
      confirmed: false,
      zone: '',
      parameters: '',
      paramValues: {},
      extraNote: '',
      enableTimer: false,
      durationMinutes: 0,
    });
  }
}
