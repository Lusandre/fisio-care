import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheck,
  lucideChevronsUpDown,
  lucideClock,
  lucideSearch,
  lucideUserPlus,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { HlmSwitch } from '@spartan-ng/helm/switch';
import {
  Appointment,
  AppointmentType,
  DocumentType,
  Patient,
  TherapyType,
} from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { DateInputEsComponent } from '../../../../shared/components/date-input-es/date-input-es.component';
import { PhoneNumberPickerComponent } from '../../../../shared/components/phone-number-picker/phone-number-picker.component';
import {
  addDaysIso,
  isWeekendIso,
  nextWeekdayIso,
} from '../../../../shared/utils/date.utils';
import { venezuelanMobileValidator } from '../../../../shared/validators/phone.validator';
import {
  CLINIC_TOTAL_BEDS,
  DEFAULT_APPOINTMENT_DURATION_MINUTES,
  DURATION_OPTIONS,
  TIME_SLOTS_30MIN,
  addMinutesToTime,
  appointmentsOverlap,
  countConcurrentClinicAppointments,
  formatIsoDateEs,
  getMaxDurationMinutesForStart,
  getTherapistColor,
  parseTimeToMinutes,
} from '../agenda-models';

export interface AppointmentFormDialogContext {
  mode: 'create' | 'edit';
  appointment?: Appointment;
  initialDate: string;
  initialTime: string;
  initialDurationMinutes?: number;
  initialTherapistId?: string;
  initialPatientId?: string;
}

export interface AppointmentFormDialogResult {
  saved: boolean;
}

const APPOINTMENT_TYPES: readonly { value: AppointmentType; label: string }[] = [
  { value: 'Primera valoración', label: 'Primera valoración' },
  { value: 'Sesión de terapia', label: 'Sesión de fisioterapia' },
];

const FIRST_EVALUATION_THERAPY_TYPES: readonly TherapyType[] = [
  'Fisioterapia',
  'Fisiatría',
];

const SESSION_THERAPY_TYPES: readonly TherapyType[] = [
  'Fisioterapia',
  'Láser',
  'Ondas de choque',
  'Tecarterapia',
  'Descarga muscular',
];

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function trimmedMinLength(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return { required: true };
    return val.length >= min ? null : { minlength: true };
  };
}

function cedulaDigitsRangeValidator(min = 6, max = 9): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D/g, '');
    if (!digits) return { required: true };
    return digits.length >= min && digits.length <= max ? null : { cedulaDigits: true };
  };
}

@Component({
  selector: 'app-appointment-form-dialog',
  imports: [
    ReactiveFormsModule,
    HlmDialogImports,
    HlmFieldImports,
    HlmBadgeImports,
    HlmPopoverImports,
    HlmButton,
    HlmInput,
    HlmLabel,
    HlmSelectImports,
    HlmSwitch,
    HlmSpinner,
    DateInputEsComponent,
    PhoneNumberPickerComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideAlertCircle,
      lucideClock,
      lucideUserPlus,
      lucideSearch,
      lucideChevronsUpDown,
      lucideCheck,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey($event)',
  },
  templateUrl: './appointment-form-dialog.component.html',
})
export class AppointmentFormDialogComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<AppointmentFormDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<AppointmentFormDialogContext>();

  private readonly patientSearchInput =
    viewChild<ElementRef<HTMLInputElement>>('patientSearchInput');

  protected readonly timeSlots = TIME_SLOTS_30MIN;
  protected readonly appointmentTypes = APPOINTMENT_TYPES;
  protected readonly totalBeds = CLINIC_TOTAL_BEDS;

  protected readonly isEditMode = this.ctx.mode === 'edit' && Boolean(this.ctx.appointment);
  protected readonly submitted = signal(false);
  protected readonly quickPatientMode = signal(false);
  protected readonly confirmingDiscard = signal(false);
  protected readonly patientPopoverState = signal<'open' | 'closed'>('closed');
  protected readonly patientSearchQuery = signal('');
  protected readonly activeOptionIndex = signal(0);
  protected readonly saving = signal(false);

  protected readonly selectedTherapistId = signal(
    this.ctx.appointment?.therapistId ??
      (this.ctx.initialTherapistId && this.ctx.initialTherapistId !== 'all'
        ? this.ctx.initialTherapistId
        : ''),
  );
  protected readonly dateControl = new FormControl(
    this.ctx.appointment?.date ?? nextWeekdayIso(this.ctx.initialDate),
    { nonNullable: true, validators: [Validators.required] },
  );
  protected readonly dateValue = toSignal(this.dateControl.valueChanges, {
    initialValue: this.dateControl.value,
  });
  protected readonly time = signal(this.ctx.appointment?.time ?? this.ctx.initialTime);
  protected readonly durationMinutes = signal(
    Math.min(
      this.ctx.appointment?.durationMinutes ??
        this.ctx.initialDurationMinutes ??
        DEFAULT_APPOINTMENT_DURATION_MINUTES,
      getMaxDurationMinutesForStart(this.ctx.appointment?.time ?? this.ctx.initialTime),
    ),
  );

  protected readonly availableDurationOptions = computed(() => {
    const maxDur = getMaxDurationMinutesForStart(this.time());
    return DURATION_OPTIONS.filter((opt) => opt.value <= maxDur);
  });

  protected readonly selectedPatientId = signal(
    this.ctx.appointment?.patientId ?? this.ctx.initialPatientId ?? '',
  );
  protected readonly quickNameControl = new FormControl('', {
    nonNullable: true,
    validators: [trimmedMinLength(3)],
  });
  protected readonly quickNameValue = toSignal(this.quickNameControl.valueChanges, {
    initialValue: this.quickNameControl.value,
  });
  protected readonly quickIsMinor = signal(false);
  protected readonly quickDocType = signal<DocumentType>('V');
  protected readonly quickDocNumberControl = new FormControl('', {
    nonNullable: true,
    validators: [cedulaDigitsRangeValidator(6, 9)],
  });
  protected readonly quickDocNumberValue = toSignal(this.quickDocNumberControl.valueChanges, {
    initialValue: this.quickDocNumberControl.value,
  });
  protected readonly quickRepNameControl = new FormControl('', {
    nonNullable: true,
    validators: [trimmedMinLength(3)],
  });
  protected readonly quickRepNameValue = toSignal(this.quickRepNameControl.valueChanges, {
    initialValue: this.quickRepNameControl.value,
  });
  protected readonly quickRepDocType = signal<DocumentType>('V');
  protected readonly quickRepDocNumberControl = new FormControl('', {
    nonNullable: true,
    validators: [cedulaDigitsRangeValidator(6, 9)],
  });
  protected readonly quickRepDocNumberValue = toSignal(
    this.quickRepDocNumberControl.valueChanges,
    { initialValue: this.quickRepDocNumberControl.value },
  );
  protected readonly quickPhoneControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, venezuelanMobileValidator()],
  });
  protected readonly quickPhoneValue = toSignal(this.quickPhoneControl.valueChanges, {
    initialValue: this.quickPhoneControl.value,
  });

  protected readonly appointmentType = signal<AppointmentType>(
    this.ctx.appointment?.type ??
      this.resolveDefaultAppointmentType(this.selectedPatientId(), false),
  );
  protected readonly availableTherapyTypes = computed<readonly TherapyType[]>(() =>
    this.appointmentType() === 'Primera valoración'
      ? FIRST_EVALUATION_THERAPY_TYPES
      : SESSION_THERAPY_TYPES,
  );
  protected readonly therapyType = signal<TherapyType>(
    this.ctx.appointment?.therapyType ?? 'Fisioterapia',
  );
  protected readonly notesControl = new FormControl(this.ctx.appointment?.notes ?? '', {
    nonNullable: true,
  });
  protected readonly readmitReasonControl = new FormControl('', {
    nonNullable: true,
  });
  protected readonly formError = signal<string | null>(null);

  protected readonly selectedTherapistName = computed(
    () => this.state.getTherapistById(this.selectedTherapistId())?.fullName ?? 'este fisio',
  );

  protected readonly selectedTherapistColor = computed<string | null>(() => {
    const id = this.selectedTherapistId();
    if (!id) return null;
    return getTherapistColor(id, this.state.therapists()).dot;
  });

  protected therapistColor(id: string): string {
    return getTherapistColor(id, this.state.therapists()).dot;
  }

  protected readonly formattedSelectedDate = computed(() =>
    formatIsoDateEs(this.dateValue() || this.ctx.initialDate),
  );

  protected readonly hasUnsavedQuickPatientData = computed(() => {
    if (this.isEditMode || !this.quickPatientMode()) return false;
    return Boolean(
      this.quickNameValue().trim() ||
        this.quickDocNumberValue().trim() ||
        this.quickRepNameValue().trim() ||
        this.quickRepDocNumberValue().trim() ||
        this.quickPhoneValue().trim(),
    );
  });

  protected readonly selectedPatient = computed(() =>
    this.state.getPatientById(this.selectedPatientId()) ?? null,
  );

  private readonly recentCutoffIso = computed(() =>
    addDaysIso(this.state.todayIso, -30),
  );

  private readonly activeWithTherapistIds = computed(() => {
    const therapistId = this.selectedTherapistId();
    const cutoff = this.recentCutoffIso();
    const ids = new Set<string>();
    if (!therapistId) return ids;
    for (const apt of this.state.appointments()) {
      if (
        apt.therapistId === therapistId &&
        apt.status !== 'Cancelada' &&
        apt.date >= cutoff
      ) {
        ids.add(apt.patientId);
      }
    }
    return ids;
  });

  private readonly recentlyActivePatientIds = computed(() => {
    const cutoff = this.recentCutoffIso();
    const ids = new Set<string>();
    for (const apt of this.state.appointments()) {
      if (apt.status !== 'Cancelada' && apt.date >= cutoff) {
        ids.add(apt.patientId);
      }
    }
    return ids;
  });

  protected readonly therapistActivePatients = computed<Patient[]>(() => {
    const withTherapist = this.activeWithTherapistIds();
    return this.state
      .patients()
      .filter((p) => p.careStatus !== 'discharged' && withTherapist.has(p.id));
  });

  protected readonly otherActivePatients = computed<Patient[]>(() => {
    const therapistActiveIds = new Set(this.therapistActivePatients().map((p) => p.id));
    const recentlyActive = this.recentlyActivePatientIds();
    return this.state.patients().filter((p) => {
      if (p.careStatus === 'discharged') return false;
      if (therapistActiveIds.has(p.id)) return false;
      const bal = this.state.getPatientBalance(p.id);
      const hasActiveBalance =
        bal.sessionsBalance !== 0 || bal.hasPositiveBalance;
      return (
        recentlyActive.has(p.id) ||
        hasActiveBalance ||
        p.profileStatus === 'quick'
      );
    });
  });

  protected readonly searchedPatients = computed<Patient[]>(() => {
    const q = normalizeSearch(this.patientSearchQuery());
    if (!q) return [];
    const digitsOnly = q.replace(/\D/g, '');

    return this.state
      .patients()
      .filter((p) => {
        const nameMatch = normalizeSearch(p.fullName).includes(q);
        const cedulaMatch = normalizeSearch(p.cedula).includes(q);
        const repMatch = p.representativeName
          ? normalizeSearch(p.representativeName).includes(q)
          : false;
        const digitMatch =
          digitsOnly.length >= 2 &&
          ((p.documentNumber ?? '').includes(digitsOnly) ||
            (p.representativeDocumentNumber ?? '').includes(digitsOnly));
        return nameMatch || cedulaMatch || repMatch || digitMatch;
      })
      .sort((a, b) => {
        const aDis = a.careStatus === 'discharged' ? 1 : 0;
        const bDis = b.careStatus === 'discharged' ? 1 : 0;
        if (aDis !== bDis) return aDis - bDis;
        return a.fullName.localeCompare(b.fullName);
      })
      .slice(0, 12);
  });

  protected readonly visiblePatientOptions = computed<Patient[]>(() => {
    if (this.patientSearchQuery().trim()) {
      return this.searchedPatients();
    }
    const therapistActive = this.therapistActivePatients();
    const otherActive = this.otherActivePatients();
    if (therapistActive.length > 0 || otherActive.length > 0) {
      return [...therapistActive, ...otherActive];
    }
    return this.state
      .patients()
      .filter((p) => p.careStatus !== 'discharged')
      .slice(0, 6);
  });

  protected readonly computedEndTime = computed(() =>
    addMinutesToTime(this.time(), this.durationMinutes()),
  );

  protected readonly conflictingAppointments = computed<
    readonly { id: string; patientName: string; timeRange: string }[]
  >(() => {
    const therapistId = this.selectedTherapistId();
    if (!therapistId) return [];
    const targetDate = this.dateValue() || this.ctx.initialDate;
    const start = parseTimeToMinutes(this.time());
    const end = start + Math.max(30, this.durationMinutes());
    const excludeId = this.ctx.appointment?.id;

    return this.state
      .appointments()
      .filter((apt) => {
        if (apt.id === excludeId) return false;
        if (apt.therapistId !== therapistId || apt.date !== targetDate) return false;
        if (apt.status === 'Cancelada' || apt.status === 'No asistió') return false;
        const aptStart = parseTimeToMinutes(apt.time);
        const aptEnd = aptStart + (apt.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES);
        return appointmentsOverlap(start, end, aptStart, aptEnd);
      })
      .map((apt) => ({
        id: apt.id,
        patientName: this.state.getPatientById(apt.patientId)?.fullName ?? 'Paciente',
        timeRange: `${apt.time}–${addMinutesToTime(
          apt.time,
          apt.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES,
        )}`,
      }));
  });

  protected readonly hasScheduleConflict = computed(
    () => this.conflictingAppointments().length > 0,
  );

  protected readonly concurrentClinicCount = computed(() =>
    countConcurrentClinicAppointments(this.state.appointments(), {
      date: this.dateValue() || this.ctx.initialDate,
      time: this.time(),
      durationMinutes: this.durationMinutes(),
      excludeAppointmentId: this.ctx.appointment?.id,
    }),
  );

  protected readonly hasClinicBedCapacityWarning = computed(
    () => this.concurrentClinicCount() >= CLINIC_TOTAL_BEDS,
  );

  protected readonly therapistItemToString = (id: string): string => {
    const t = this.state.getTherapistById(id);
    return t ? t.fullName : 'Seleccionar fisioterapeuta';
  };

  protected readonly durationItemToString = (value: number): string =>
    DURATION_OPTIONS.find((d) => d.value === value)?.label ?? `${value} min`;

  protected readonly appointmentTypeItemToString = (type: AppointmentType): string =>
    this.appointmentTypes.find((t) => t.value === type)?.label ?? type;

  protected onPopoverStateChange(state: 'open' | 'closed'): void {
    this.patientPopoverState.set(state);
    if (state === 'open') {
      this.activeOptionIndex.set(0);
      queueMicrotask(() => {
        this.patientSearchInput()?.nativeElement.focus();
      });
    }
  }

  protected onPatientSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement | null)?.value ?? '';
    this.patientSearchQuery.set(val);
    this.activeOptionIndex.set(0);
  }

  protected readonly activeOptionId = computed<string | null>(() => {
    const options = this.visiblePatientOptions();
    const chosen = options[this.activeOptionIndex()];
    return chosen ? `apt-patient-opt-${chosen.id}` : null;
  });

  protected onPatientSearchKeydown(event: KeyboardEvent): void {
    const options = this.visiblePatientOptions();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (options.length > 0) {
        this.activeOptionIndex.update((i) => (i + 1) % options.length);
        this.scrollActiveOptionIntoView();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length > 0) {
        this.activeOptionIndex.update((i) => (i - 1 + options.length) % options.length);
        this.scrollActiveOptionIntoView();
      }
    } else if (event.key === 'Enter') {
      if (options.length > 0) {
        event.preventDefault();
        const chosen = options[this.activeOptionIndex()] ?? options[0];
        if (chosen) {
          this.selectExistingPatient(chosen);
        }
      }
    }
  }

  private scrollActiveOptionIntoView(): void {
    queueMicrotask(() => {
      const id = this.activeOptionId();
      if (!id || typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    });
  }

  private focusControlById(id: string): void {
    if (typeof document === 'undefined') return;
    queueMicrotask(() => {
      document.getElementById(id)?.focus();
    });
  }

  protected isHighlightedPatient(patientId: string): boolean {
    const options = this.visiblePatientOptions();
    return options[this.activeOptionIndex()]?.id === patientId;
  }

  protected openQuickPatientFromSearch(): void {
    const q = this.patientSearchQuery().trim();
    const digits = q.replace(/\D/g, '');
    if (q) {
      if (digits.length >= 5 && digits.length === q.replace(/[\s.-]/g, '').length) {
        this.quickDocNumberControl.setValue(digits.slice(0, 9));
        this.quickNameControl.setValue('');
      } else {
        this.quickNameControl.setValue(q);
      }
    }
    this.patientPopoverState.set('closed');
    this.quickPatientMode.set(true);
    this.formError.set(null);
    if (!this.isEditMode) {
      this.setAppointmentTypeWithDefaultTherapy('Primera valoración');
    }
  }

  protected exitQuickPatientMode(): void {
    this.quickPatientMode.set(false);
    this.formError.set(null);
    if (!this.isEditMode) {
      this.setAppointmentTypeWithDefaultTherapy(
        this.resolveDefaultAppointmentType(this.selectedPatientId(), false),
      );
    }
  }

  protected selectExistingPatient(patient: Patient): void {
    this.selectedPatientId.set(patient.id);
    this.patientPopoverState.set('closed');
    this.patientSearchQuery.set('');
    this.formError.set(null);
    if (!this.isEditMode) {
      this.setAppointmentTypeWithDefaultTherapy(
        this.resolveDefaultAppointmentType(patient.id, false),
      );
    }
  }

  private resolveDefaultAppointmentType(
    patientId: string,
    isQuickCreate: boolean,
  ): AppointmentType {
    if (isQuickCreate || !patientId) {
      return 'Primera valoración';
    }
    const pat = this.state.getPatientById(patientId);
    if (pat?.careStatus === 'discharged') {
      return 'Primera valoración';
    }
    const bal = this.state.getPatientBalance(patientId);
    const hasPriorAppointment = this.state
      .appointments()
      .some((a) => a.patientId === patientId && a.status !== 'Cancelada');
    const hasPriorSessions = bal.sessionsUsed > 0 || bal.sessionsPaid > 0;
    return hasPriorSessions || hasPriorAppointment
      ? 'Sesión de terapia'
      : 'Primera valoración';
  }

  protected onControlDigitsInput(control: FormControl<string>, event: Event): void {
    const raw = (event.target as HTMLInputElement | null)?.value ?? '';
    const clean = raw.replace(/\D/g, '').slice(0, 9);
    control.setValue(clean);
  }

  protected onDocTypeChange(
    target: { set: (v: DocumentType) => void },
    value: DocumentType | DocumentType[] | null | undefined,
  ): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved === 'V' || resolved === 'E') target.set(resolved);
  }

  protected onSingleStringSelect(
    target: { set: (v: string) => void },
    value: string | string[] | null | undefined,
  ): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved) target.set(resolved);
  }

  protected onTimeChange(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (!resolved) return;
    this.time.set(resolved);
    const maxDur = getMaxDurationMinutesForStart(resolved);
    if (this.durationMinutes() > maxDur) {
      const validOptions = DURATION_OPTIONS.filter((o) => o.value <= maxDur);
      const fallback = validOptions[validOptions.length - 1]?.value ?? 30;
      this.durationMinutes.set(fallback);
    }
  }

  protected onDurationChange(value: number | number[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (typeof resolved === 'number' && Number.isFinite(resolved)) {
      this.durationMinutes.set(resolved);
    }
  }

  protected onAppointmentTypeChange(
    value: AppointmentType | AppointmentType[] | null | undefined,
  ): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved) {
      this.setAppointmentTypeWithDefaultTherapy(resolved);
    }
  }

  private setAppointmentTypeWithDefaultTherapy(type: AppointmentType): void {
    this.appointmentType.set(type);
    const allowed =
      type === 'Primera valoración'
        ? FIRST_EVALUATION_THERAPY_TYPES
        : SESSION_THERAPY_TYPES;
    if (!allowed.includes(this.therapyType())) {
      this.therapyType.set(allowed[0]);
    }
  }

  protected onTherapyTypeChange(value: TherapyType | TherapyType[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved) this.therapyType.set(resolved);
  }

  protected hasControlError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.submitted());
  }

  protected onEscapeKey(event: Event): void {
    if (this.saving()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.patientPopoverState() === 'open') return;
    if (this.hasUnsavedQuickPatientData() && !this.confirmingDiscard()) {
      event.preventDefault();
      event.stopPropagation();
      this.confirmingDiscard.set(true);
    }
  }

  protected cancel(): void {
    if (this.saving()) return;
    if (this.hasUnsavedQuickPatientData() && !this.confirmingDiscard()) {
      this.confirmingDiscard.set(true);
      return;
    }
    this.dialogRef.close({ saved: false });
  }

  protected confirmDiscardAndClose(): void {
    if (this.saving()) return;
    this.confirmingDiscard.set(false);
    this.dialogRef.close({ saved: false });
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.submitted.set(true);
    this.formError.set(null);
    this.dateControl.markAsTouched();

    if (!this.selectedTherapistId()) {
      this.formError.set('Selecciona un fisioterapeuta para la cita.');
      this.focusControlById('apt-therapist');
      return;
    }

    if (this.dateControl.invalid || !this.dateControl.value) {
      this.formError.set(
        this.dateControl.hasError('minDate')
          ? 'No puedes agendar una cita en una fecha anterior a hoy.'
          : this.dateControl.hasError('weekendDate')
            ? 'Solo se pueden agendar citas de lunes a viernes.'
            : 'Ingresa una fecha válida en formato DD/MM/AAAA.',
      );
      this.focusControlById('apt-date');
      return;
    }

    if (isWeekendIso(this.dateControl.value)) {
      this.formError.set('Solo se pueden agendar citas de lunes a viernes.');
      this.focusControlById('apt-date');
      return;
    }

    const maxAllowedDuration = getMaxDurationMinutesForStart(this.time());
    if (this.durationMinutes() > maxAllowedDuration) {
      this.formError.set(
        `La cita excede el horario de cierre (16:00). Duración máxima desde las ${this.time()}: ${maxAllowedDuration} min.`,
      );
      this.focusControlById('apt-duration');
      return;
    }

    const isQuickCreate = !this.isEditMode && this.quickPatientMode();
    if (isQuickCreate) {
      this.quickNameControl.markAsTouched();
      this.quickPhoneControl.markAsTouched();
      if (this.quickIsMinor()) {
        this.quickRepNameControl.markAsTouched();
        this.quickRepDocNumberControl.markAsTouched();
      } else {
        this.quickDocNumberControl.markAsTouched();
      }

      if (this.quickNameControl.invalid) {
        this.formError.set('Revisa los campos obligatorios del registro rápido de paciente.');
        this.focusControlById('quick-apt-name');
        return;
      }
      if (this.quickIsMinor()) {
        if (this.quickRepNameControl.invalid) {
          this.formError.set('Revisa los campos obligatorios del registro rápido de paciente.');
          this.focusControlById('quick-apt-rep-name');
          return;
        }
        if (this.quickRepDocNumberControl.invalid) {
          this.formError.set('Revisa los campos obligatorios del registro rápido de paciente.');
          this.focusControlById('quick-apt-rep-doc');
          return;
        }
      } else if (this.quickDocNumberControl.invalid) {
        this.formError.set('Revisa los campos obligatorios del registro rápido de paciente.');
        this.focusControlById('quick-apt-doc');
        return;
      }
      if (this.quickPhoneControl.invalid) {
        this.formError.set('Revisa los campos obligatorios del registro rápido de paciente.');
        this.focusControlById('quick-apt-phone');
        return;
      }
    } else if (!this.selectedPatientId()) {
      this.formError.set('Selecciona o registra un paciente para la cita.');
      this.focusControlById('apt-patient');
      return;
    }

    this.saving.set(true);
    try {
      let patientId = this.selectedPatientId();

      let reactivatedEpisodeId: string | undefined;

      if (isQuickCreate) {
        const { patient, error } = await this.state.quickCreatePatient({
          fullName: this.quickNameControl.value.trim(),
          isMinorWithoutId: this.quickIsMinor(),
          documentType: this.quickDocType(),
          documentNumber: this.quickDocNumberControl.value,
          representativeName: this.quickRepNameControl.value.trim(),
          representativeDocumentType: this.quickRepDocType(),
          representativeDocumentNumber: this.quickRepDocNumberControl.value,
          phone: this.quickPhoneControl.value.trim(),
        });

        if (error || !patient) {
          this.formError.set(error ?? 'No se pudo registrar el paciente.');
          return;
        }
        // Fijar inmediatamente el paciente creado para evitar duplicados si falla el paso de cita
        patientId = patient.id;
        this.selectedPatientId.set(patient.id);
        this.quickPatientMode.set(false);
      } else {
        const existingPat = this.state.getPatientById(patientId);
        if (existingPat?.careStatus === 'discharged' && this.state.readmitPatient) {
          const readmitRes = await this.state.readmitPatient({
            patientId,
            reason:
              this.readmitReasonControl.value.trim() ||
              this.notesControl.value.trim() ||
              'Nuevo ingreso',
          });
          if (!readmitRes.ok) {
            this.formError.set(
              readmitRes.error ?? 'No se pudo reactivar al paciente para la cita.',
            );
            return;
          }
          reactivatedEpisodeId = readmitRes.episode?.id;
        }
      }

      const payload = {
        patientId,
        therapistId: this.selectedTherapistId(),
        date: this.dateControl.value || this.ctx.initialDate,
        time: this.time(),
        durationMinutes: this.durationMinutes(),
        type: this.appointmentType(),
        therapyType: this.therapyType(),
        notes: this.notesControl.value.trim(),
        ...(reactivatedEpisodeId ? { episodeId: reactivatedEpisodeId } : {}),
      };

      if (this.isEditMode && this.ctx.appointment) {
        const result = await this.state.updateAppointment(this.ctx.appointment.id, payload);
        if (!result.ok) {
          this.formError.set(result.error ?? 'No se pudo reprogramar la cita.');
          return;
        }
      } else {
        const result = await this.state.addAppointment(payload);
        if (!result.ok) {
          this.formError.set(result.error ?? 'No se pudo guardar la cita.');
          return;
        }
      }

      this.dialogRef.close({ saved: true });
    } catch {
      this.formError.set(
        'Error de conexión al guardar la cita. Verifica tu Wi-Fi e intenta nuevamente.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
