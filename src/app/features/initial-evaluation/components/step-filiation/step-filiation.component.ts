import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserCheck } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { Patient } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { DateInputEsComponent } from '../../../../shared/components/date-input-es/date-input-es.component';
import { PhoneNumberPickerComponent } from '../../../../shared/components/phone-number-picker/phone-number-picker.component';
import { ReferralComboboxComponent } from '../../../../shared/components/referral-combobox/referral-combobox.component';
import { Step1FormGroup } from '../../evaluation-form.types';
import {
  CedulaPrefix,
  DOMINANT_HAND_OPTIONS,
  formatCedulaThousands,
} from '../../initial-evaluation.models';

@Component({
  selector: 'app-step-filiation',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HlmBadgeImports,
    DateInputEsComponent,
    PhoneNumberPickerComponent,
    ReferralComboboxComponent,
    NgIcon,
  ],
  providers: [provideIcons({ lucideUserCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-filiation.component.html',
})
export class StepFiliationComponent {
  protected readonly clinicState = inject(ClinicStateService);

  readonly form = input.required<Step1FormGroup>();
  readonly attempted = input<boolean>(false);
  readonly todayIso = input.required<string>();
  readonly computedAge = input<number>(0);
  readonly isEditMode = input<boolean>(false);
  readonly prefillPatient = output<Patient>();

  protected readonly dominantHands = DOMINANT_HAND_OPTIONS;
  protected readonly cedulaPrefixes: readonly CedulaPrefix[] = ['V-', 'E-'];

  protected readonly patientItemToString = (id: string): string => {
    const p = this.clinicState.patients().find((pat) => pat.id === id);
    return p ? `${p.fullName} · ${p.cedula}` : 'Seleccionar paciente';
  };

  protected readonly prefixItemToString = (prefix: CedulaPrefix): string => prefix;

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected onCedulaInput(): void {
    const ctrl = this.form().controls.cedulaNumber;
    const formatted = formatCedulaThousands(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted, { emitEvent: false });
    }
  }

  protected onPrefixChange(value: CedulaPrefix | CedulaPrefix[] | null | undefined): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next) {
      this.form().controls.cedulaPrefix.setValue(next);
      this.form().controls.cedulaPrefix.markAsTouched();
    }
  }

  protected onPrefillPatientSelect(value: string | string[] | null | undefined): void {
    const id = Array.isArray(value) ? value[0] : value;
    if (!id) return;
    const patient = this.clinicState.patients().find((p) => p.id === id);
    if (patient) {
      this.prefillPatient.emit(patient);
    }
  }
}
