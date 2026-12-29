import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertTriangle, lucideCalendarX, lucideCheckCircle2, lucideWallet } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  DISCHARGE_REASONS,
  DischargeReason,
  Patient,
  PatientEpisode,
  PatientTreatmentBalance,
  RECEPTION_DISCHARGE_REASONS,
} from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';

export interface DischargePatientDialogContext {
  patient: Patient;
  activeEpisode: PatientEpisode | null;
  editEpisode?: PatientEpisode | null;
  episodeVisitsCount: number;
  upcomingAppointmentsCount: number;
  inSessionAppointmentsCount?: number;
  balance: PatientTreatmentBalance;
}

export interface DischargePatientDialogResult {
  discharged: boolean;
  updated?: boolean;
  cancelledAppointmentsCount?: number;
  forfeitedSessions?: number;
}

@Component({
  selector: 'app-discharge-patient-dialog',
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmSelectImports,
    HlmDialogImports,
    HlmFieldImports,
    HlmButton,
    HlmLabel,
    HlmSwitch,
    HlmTextarea,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucideCheckCircle2,
      lucideAlertTriangle,
      lucideCalendarX,
      lucideWallet,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './discharge-patient-dialog.component.html',
})
export class DischargePatientDialogComponent {
  private readonly state = inject(ClinicStateService);
  private readonly auth = inject(AuthService, { optional: true });
  private readonly dialogRef = inject<BrnDialogRef<DischargePatientDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<DischargePatientDialogContext>();

  protected readonly isEditMode = Boolean(this.ctx.editEpisode);
  protected readonly isReceptionOnly = this.auth?.role?.() === 'recepcion';
  protected readonly reasons: readonly DischargeReason[] = this.isReceptionOnly
    ? RECEPTION_DISCHARGE_REASONS
    : DISCHARGE_REASONS;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly cancelFutureAppointments = signal(this.ctx.upcomingAppointmentsCount > 0);
  protected readonly forfeitRemainingSessions = signal(false);

  protected readonly form = new FormGroup({
    reason: new FormControl<DischargeReason>(
      this.resolveInitialReason(),
      {
        nonNullable: true,
        validators: [Validators.required],
      },
    ),
    notes: new FormControl<string>(this.ctx.editEpisode?.dischargeNotes ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(500)],
    }),
  });

  private resolveInitialReason(): DischargeReason {
    const existing = this.ctx.editEpisode?.dischargeReason;
    if (existing && this.reasons.includes(existing)) {
      return existing;
    }
    return this.isReceptionOnly ? 'Alta voluntaria' : 'Alta terapéutica';
  }

  protected get isInSession(): boolean {
    return !this.isEditMode && (this.ctx.inSessionAppointmentsCount ?? 0) > 0;
  }

  protected get hasPositiveSessionsCredit(): boolean {
    return !this.isEditMode && this.ctx.balance.sessionsBalance > 0;
  }

  protected get hasPendingBalance(): boolean {
    const b = this.ctx.balance;
    return b.sessionsBalance !== 0 || b.extras.some((e) => e.balance !== 0);
  }

  protected onReasonChange(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (typeof resolved === 'string' && this.reasons.includes(resolved as DischargeReason)) {
      this.form.controls.reason.setValue(resolved as DischargeReason);
    }
  }

  protected onCancelFutureChange(checked: boolean): void {
    this.cancelFutureAppointments.set(checked);
  }

  protected onForfeitRemainingChange(checked: boolean): void {
    this.forfeitRemainingSessions.set(checked);
  }

  protected close(): void {
    if (this.saving()) return;
    this.dialogRef.close({ discharged: false });
  }

  protected async confirmDischarge(): Promise<void> {
    if (this.saving()) return;
    if (this.isInSession) {
      this.errorMessage.set(
        'El paciente tiene una sesión en curso (En sala). Finaliza o devuelve la camilla antes de dar de alta.',
      );
      return;
    }
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      if (this.isEditMode && this.ctx.editEpisode) {
        const updateRes = await this.state.updateEpisodeDischargeInfo({
          episodeId: this.ctx.editEpisode.id,
          dischargeReason: this.form.controls.reason.value,
          dischargeNotes: this.form.controls.notes.value.trim(),
        });
        if (!updateRes.ok) {
          this.errorMessage.set(
            updateRes.error ?? 'No se pudo actualizar la nota de alta.',
          );
          return;
        }
        this.dialogRef.close({ discharged: false, updated: true });
        return;
      }

      const res = await this.state.dischargePatient({
        patientId: this.ctx.patient.id,
        dischargeReason: this.form.controls.reason.value,
        dischargeNotes: this.form.controls.notes.value.trim(),
        cancelFutureAppointments:
          this.ctx.upcomingAppointmentsCount > 0 && this.cancelFutureAppointments(),
        ...(this.hasPositiveSessionsCredit && this.forfeitRemainingSessions()
          ? { forfeitRemainingSessions: true }
          : {}),
      });

      if (!res.ok) {
        this.errorMessage.set(res.error ?? 'No se pudo completar el alta del paciente.');
        return;
      }

      this.dialogRef.close({
        discharged: true,
        cancelledAppointmentsCount: res.cancelledCount ?? 0,
        ...(res.forfeitedSessions ? { forfeitedSessions: res.forfeitedSessions } : {}),
      });
    } finally {
      this.saving.set(false);
    }
  }
}
