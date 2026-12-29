import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch, lucideUserCheck, lucideX } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSwitch } from '@spartan-ng/helm/switch';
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
    HlmSwitch,
    HlmBadgeImports,
    DateInputEsComponent,
    PhoneNumberPickerComponent,
    ReferralComboboxComponent,
    NgIcon,
  ],
  providers: [provideIcons({ lucideUserCheck, lucideSearch, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-filiation.component.html',
})
export class StepFiliationComponent {
  protected readonly clinicState = inject(ClinicStateService);
  private readonly destroyRef = inject(DestroyRef);
  private closePickerTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.closePickerTimer) clearTimeout(this.closePickerTimer);
    });
  }

  readonly form = input.required<Step1FormGroup>();
  readonly attempted = input<boolean>(false);
  readonly todayIso = input.required<string>();
  readonly computedAge = input<number>(0);
  readonly allowPatientPrefill = input<boolean>(false);
  readonly prefillPatient = output<Patient>();

  protected readonly dominantHands = DOMINANT_HAND_OPTIONS;
  protected readonly cedulaPrefixes: readonly CedulaPrefix[] = ['V-', 'E-'];
  protected readonly patientSearchQuery = signal('');
  protected readonly patientPickerOpen = signal(false);
  protected readonly activeOptionIndex = signal(-1);

  protected readonly filteredPrefillPatients = computed<Patient[]>(() => {
    const q = this.patientSearchQuery().trim().toLowerCase();
    const list = this.clinicState.patients();
    const sortByCareStatus = (a: Patient, b: Patient) =>
      (a.careStatus === 'discharged' ? 1 : 0) - (b.careStatus === 'discharged' ? 1 : 0);
    if (!q) {
      return [...list].sort(sortByCareStatus).slice(0, 12);
    }
    const digits = q.replace(/\D/g, '');
    return list
      .filter((p) => {
        if (p.fullName.toLowerCase().includes(q)) return true;
        if (p.cedula.toLowerCase().includes(q)) return true;
        if (digits && p.cedula.replace(/\D/g, '').includes(digits)) return true;
        return false;
      })
      .sort(sortByCareStatus)
      .slice(0, 12);
  });

  protected readonly prefixItemToString = (prefix: CedulaPrefix): string => prefix;

  protected onPatientSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.patientSearchQuery.set(value);
    this.patientPickerOpen.set(true);
    this.activeOptionIndex.set(0);
  }

  protected onPatientSearchKeydown(event: KeyboardEvent): void {
    const list = this.filteredPrefillPatients();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.patientPickerOpen.set(true);
      if (list.length > 0) {
        this.activeOptionIndex.update((i) => (i + 1) % list.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.length > 0) {
        this.activeOptionIndex.update((i) => (i <= 0 ? list.length - 1 : i - 1));
      }
      return;
    }
    if (event.key === 'Enter' && this.patientPickerOpen()) {
      const idx = this.activeOptionIndex();
      if (idx >= 0 && idx < list.length) {
        event.preventDefault();
        this.selectPrefillPatient(list[idx]);
      }
      return;
    }
    if (event.key === 'Escape') {
      this.patientPickerOpen.set(false);
      this.activeOptionIndex.set(-1);
    }
  }

  protected openPatientPicker(): void {
    this.patientPickerOpen.set(true);
  }

  protected closePatientPickerDelayed(): void {
    if (this.closePickerTimer) clearTimeout(this.closePickerTimer);
    this.closePickerTimer = setTimeout(() => {
      this.patientPickerOpen.set(false);
      this.activeOptionIndex.set(-1);
    }, 150);
  }

  protected clearPatientSearch(): void {
    this.patientSearchQuery.set('');
    this.patientPickerOpen.set(false);
    this.activeOptionIndex.set(-1);
  }

  protected selectPrefillPatient(patient: Patient): void {
    this.patientSearchQuery.set(`${patient.fullName} · ${patient.cedula}`);
    this.patientPickerOpen.set(false);
    this.activeOptionIndex.set(-1);
    this.prefillPatient.emit(patient);
  }

  protected setDominantHand(hand: (typeof DOMINANT_HAND_OPTIONS)[number]): void {
    this.form().controls.dominantHand.setValue(hand);
    this.form().controls.dominantHand.markAsDirty();
  }

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected onMinorToggle(checked: boolean): void {
    this.form().controls.isMinorWithoutId.setValue(checked);
    this.form().controls.isMinorWithoutId.markAsDirty();
    if (checked) {
      this.form().controls.cedulaNumber.setValue('');
      this.form().controls.cedulaNumber.markAsUntouched();
    }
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
}
