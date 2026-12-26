import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { DocumentType, Patient } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';

export interface EditPatientDialogContext {
  patient: Patient;
}

export interface EditPatientDialogResult {
  saved: boolean;
  patient?: Patient;
}

function trimmedMinLength(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (val.length === 0) return { required: true };
    return val.length >= min ? null : { minlength: { requiredLength: min, actualLength: val.length } };
  };
}

function phoneDigitsValidator(minDigits = 7): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = String(control.value ?? '').trim();
    if (!raw) return { required: true };
    if (!/^[+\d\s()-]{7,20}$/.test(raw)) return { phoneFormat: true };
    const digits = raw.replace(/\D/g, '');
    return digits.length >= minDigits ? null : { phoneFormat: true };
  };
}

@Component({
  selector: 'app-edit-patient-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmInput,
    HlmNativeSelectImports,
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
    fullName: [this.ctx.patient.fullName, [trimmedMinLength(3)]],
    phone: [this.ctx.patient.phone, [phoneDigitsValidator(7)]],
    email: [this.ctx.patient.email ?? '', [Validators.email]],
    address: [this.ctx.patient.address ?? ''],
    representativeName: [
      this.ctx.patient.representativeName ?? '',
      this.ctx.patient.isMinorWithoutId ? [trimmedMinLength(3)] : [],
    ],
    representativeDocumentType: [
      (this.ctx.patient.representativeDocumentType ?? 'V') as DocumentType,
    ],
    representativeDocumentNumber: [
      this.ctx.patient.representativeDocumentNumber ?? '',
      this.ctx.patient.isMinorWithoutId ? [Validators.pattern(/^[\d.\s]{5,15}$/)] : [],
    ],
  });

  protected hasError(
    controlName:
      | 'fullName'
      | 'phone'
      | 'email'
      | 'representativeName'
      | 'representativeDocumentNumber',
  ): boolean {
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
        address: raw.address,
        ...(this.ctx.patient.isMinorWithoutId
          ? {
              representativeName: raw.representativeName,
              representativeDocumentType: raw.representativeDocumentType,
              representativeDocumentNumber: raw.representativeDocumentNumber.replace(/[^\d]/g, ''),
            }
          : {}),
      });

      if (result.error) {
        this.errorMessage.set(result.error);
        return;
      }

      this.dialogRef.close({ saved: true, patient: result.patient });
    } catch {
      this.errorMessage.set(
        'Ocurrió un error inesperado al guardar los datos. Intenta nuevamente.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
