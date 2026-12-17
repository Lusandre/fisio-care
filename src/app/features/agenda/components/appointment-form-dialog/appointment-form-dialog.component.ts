import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { DURATION_OPTIONS, TIME_SLOTS_30MIN, addMinutesToTime } from '../agenda-models';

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

@Component({
  selector: 'app-appointment-form-dialog',
  imports: [
    FormsModule,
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
  templateUrl: './appointment-form-dialog.component.html',
})
export class AppointmentFormDialogComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<AppointmentFormDialogResult>>(BrnDialogRef);
  protected readonly ctx = injectBrnDialogContext<AppointmentFormDialogContext>();

  protected readonly timeSlots = TIME_SLOTS_30MIN;
  protected readonly durationOptions = DURATION_OPTIONS;
  protected readonly appointmentTypes = APPOINTMENT_TYPES;

  protected readonly isEditMode = this.ctx.mode === 'edit' && Boolean(this.ctx.appointment);
  protected readonly quickPatientMode = signal(false);
  protected readonly patientPopoverState = signal<'open' | 'closed'>('closed');
  protected readonly patientSearchQuery = signal('');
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
    this.ctx.appointment?.durationMinutes ?? this.ctx.initialDurationMinutes ?? 60,
  );

  protected readonly selectedPatientId = signal(
    this.ctx.appointment?.patientId ?? this.ctx.initialPatientId ?? '',
  );
  protected readonly quickName = signal('');
  protected readonly quickIsMinor = signal(false);
  protected readonly quickDocType = signal<DocumentType>('V');
  protected readonly quickDocNumber = signal('');
  protected readonly quickRepName = signal('');
  protected readonly quickRepDocType = signal<DocumentType>('V');
  protected readonly quickRepDocNumber = signal('');
  protected readonly quickPhoneControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, venezuelanMobileValidator()],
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
  protected readonly notes = signal(this.ctx.appointment?.notes ?? '');
  protected readonly formError = signal<string | null>(null);

  protected readonly selectedTherapistName = computed(
    () => this.state.getTherapistById(this.selectedTherapistId())?.fullName ?? 'este fisio',
  );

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
    return this.state.patients().filter((p) => withTherapist.has(p.id));
  });

  protected readonly otherActivePatients = computed<Patient[]>(() => {
    const therapistActiveIds = new Set(this.therapistActivePatients().map((p) => p.id));
    const recentlyActive = this.recentlyActivePatientIds();
    return this.state.patients().filter((p) => {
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
      .slice(0, 12);
  });

  protected readonly computedEndTime = computed(() =>
    addMinutesToTime(this.time(), this.durationMinutes()),
  );

  protected readonly hasScheduleConflict = computed(() => {
    const therapistId = this.selectedTherapistId();
    if (!therapistId) return false;
    return this.state.hasAppointmentConflict({
      therapistId,
      date: this.dateValue() || this.ctx.initialDate,
      time: this.time(),
      durationMinutes: this.durationMinutes(),
      excludeAppointmentId: this.ctx.appointment?.id,
    });
  });

  protected readonly therapistItemToString = (id: string): string => {
    const t = this.state.getTherapistById(id);
    return t ? t.fullName : 'Seleccionar fisioterapeuta';
  };

  protected readonly durationItemToString = (value: number): string =>
    this.durationOptions.find((d) => d.value === value)?.label ?? `${value} min`;

  protected readonly appointmentTypeItemToString = (type: AppointmentType): string =>
    this.appointmentTypes.find((t) => t.value === type)?.label ?? type;

  protected openQuickPatientFromSearch(): void {
    const q = this.patientSearchQuery().trim();
    const digits = q.replace(/\D/g, '');
    if (q) {
      if (digits.length >= 5 && digits.length === q.replace(/[\s.-]/g, '').length) {
        this.quickDocNumber.set(digits.slice(0, 9));
        this.quickName.set('');
      } else {
        this.quickName.set(q);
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
    const bal = this.state.getPatientBalance(patientId);
    const hasPriorAppointment = this.state
      .appointments()
      .some((a) => a.patientId === patientId && a.status !== 'Cancelada');
    const hasPriorSessions = bal.sessionsUsed > 0 || bal.sessionsPaid > 0;
    return hasPriorSessions || hasPriorAppointment
      ? 'Sesión de terapia'
      : 'Primera valoración';
  }

  protected onDigitsInput(target: { set: (v: string) => void }, raw: string): void {
    target.set(String(raw ?? '').replace(/\D/g, '').slice(0, 9));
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

  protected cancel(): void {
    this.dialogRef.close({ saved: false });
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.formError.set(null);
    this.dateControl.markAsTouched();

    if (!this.selectedTherapistId()) {
      this.formError.set('Selecciona un fisioterapeuta para la cita.');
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
      return;
    }

    if (isWeekendIso(this.dateControl.value)) {
      this.formError.set('Solo se pueden agendar citas de lunes a viernes.');
      return;
    }

    if (this.hasScheduleConflict()) return;

    let patientId = this.selectedPatientId();
    if (!this.isEditMode && this.quickPatientMode()) {
      const fullName = this.quickName().trim();
      this.quickPhoneControl.markAsTouched();
      const phone = this.quickPhoneControl.value.trim();

      if (fullName.length < 3) {
        this.formError.set('Ingresa el nombre completo del paciente (mínimo 3 caracteres).');
        return;
      }

      if (this.quickPhoneControl.invalid || !phone) {
        this.formError.set('Ingresa un número de teléfono válido.');
        return;
      }

      if (this.quickIsMinor()) {
        const repName = this.quickRepName().trim();
        const repDoc = this.quickRepDocNumber().replace(/\D/g, '');
        if (repName.length < 3 || repDoc.length < 6 || repDoc.length > 9) {
          this.formError.set(
            'Para un menor sin cédula, completa el nombre y cédula (6–9 dígitos) del representante.',
          );
          return;
        }
      } else {
        const doc = this.quickDocNumber().replace(/\D/g, '');
        if (doc.length < 6 || doc.length > 9) {
          this.formError.set('La cédula debe tener entre 6 y 9 dígitos numéricos.');
          return;
        }
      }

      this.saving.set(true);
      try {
        const { patient, error } = await this.state.quickCreatePatient({
          fullName,
          isMinorWithoutId: this.quickIsMinor(),
          documentType: this.quickDocType(),
          documentNumber: this.quickDocNumber(),
          representativeName: this.quickRepName(),
          representativeDocumentType: this.quickRepDocType(),
          representativeDocumentNumber: this.quickRepDocNumber(),
          phone,
        });

        if (error || !patient) {
          this.formError.set(error ?? 'No se pudo registrar el paciente.');
          return;
        }
        patientId = patient.id;
      } finally {
        this.saving.set(false);
      }
    }

    if (!patientId) {
      this.formError.set('Selecciona o registra un paciente para la cita.');
      return;
    }

    const payload = {
      patientId,
      therapistId: this.selectedTherapistId(),
      date: this.dateControl.value || this.ctx.initialDate,
      time: this.time(),
      durationMinutes: this.durationMinutes(),
      type: this.appointmentType(),
      therapyType: this.therapyType(),
      notes: this.notes(),
    };

    this.saving.set(true);
    try {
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
    } finally {
      this.saving.set(false);
    }
  }
}
