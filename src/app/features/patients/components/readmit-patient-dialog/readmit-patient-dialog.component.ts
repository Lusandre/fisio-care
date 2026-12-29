import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertTriangle, lucideRotateCcw } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { Patient, PatientEpisode } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';

export interface ReadmitPatientDialogContext {
  patient: Patient;
  nextEpisodeNumber: number;
  lastEpisode: PatientEpisode | null;
}

export interface ReadmitPatientDialogResult {
  readmitted: boolean;
  episode?: PatientEpisode;
  openEvaluation?: boolean;
}

const QUICK_REASON_CHIPS: readonly string[] = [
  'Nueva lesión / patología',
  'Recaída del cuadro anterior',
  'Seguimiento / mantenimiento',
  'Post-operatorio',
];

@Component({
  selector: 'app-readmit-patient-dialog',
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmDialogImports,
    HlmFieldImports,
    HlmButton,
    HlmInput,
    HlmSpinner,
  ],
  providers: [
    provideIcons({
      lucideRotateCcw,
      lucideAlertTriangle,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './readmit-patient-dialog.component.html',
})
export class ReadmitPatientDialogComponent {
  private readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<ReadmitPatientDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<ReadmitPatientDialogContext>();

  protected readonly quickChips = QUICK_REASON_CHIPS;
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = new FormGroup({
    reason: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(160)],
    }),
  });

  protected applyChip(label: string): void {
    this.form.controls.reason.setValue(label);
    this.form.controls.reason.markAsDirty();
  }

  protected close(): void {
    if (this.saving()) return;
    this.dialogRef.close({ readmitted: false });
  }

  protected async submit(openEvaluation = false): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);

    const trimmed = this.form.controls.reason.value.trim();
    if (trimmed !== this.form.controls.reason.value) {
      this.form.controls.reason.setValue(trimmed);
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const res = await this.state.readmitPatient({
        patientId: this.ctx.patient.id,
        reason: trimmed,
      });

      if (!res.ok || !res.episode) {
        this.errorMessage.set(res.error ?? 'No se pudo registrar el nuevo ingreso.');
        return;
      }

      this.dialogRef.close({
        readmitted: true,
        episode: res.episode,
        openEvaluation,
      });
    } finally {
      this.saving.set(false);
    }
  }
}
