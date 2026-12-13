import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { Patient } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';

export interface EditPatientDialogContext {
  patient: Patient;
}

export interface EditPatientDialogResult {
  saved: boolean;
  patient?: Patient;
}

@Component({
  selector: 'app-edit-patient-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmButton,
    HlmSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './edit-patient-dialog.component.html',
})
export class EditPatientDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<EditPatientDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<EditPatientDialogContext>();

  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    fullName: [this.ctx.patient.fullName, [Validators.required, Validators.minLength(3)]],
    phone: [this.ctx.patient.phone, [Validators.required, Validators.minLength(7)]],
    email: [this.ctx.patient.email ?? '', [Validators.email]],
    representativeName: [this.ctx.patient.representativeName ?? ''],
  });

  protected hasError(controlName: 'fullName' | 'phone' | 'email'): boolean {
    const ctrl = this.form.controls[controlName];
    return ctrl.invalid && (ctrl.touched || this.submitted());
  }

  protected cancel(): void {
    if (this.saving()) return;
    this.dialogRef.close({ saved: false });
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      const result = await this.state.updatePatientBasicInfo(this.ctx.patient.id, {
        fullName: raw.fullName,
        phone: raw.phone,
        email: raw.email,
        ...(this.ctx.patient.isMinorWithoutId
          ? { representativeName: raw.representativeName }
          : {}),
      });

      if (result.error) {
        this.errorMessage.set(result.error);
        return;
      }

      this.dialogRef.close({ saved: true, patient: result.patient });
    } finally {
      this.saving.set(false);
    }
  }
}
