import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertCircle, lucideUserPlus } from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { Appointment, AppointmentType, TherapyType } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { DURATION_OPTIONS, TIME_SLOTS_30MIN, addMinutesToTime } from '../agenda-models';

export interface AppointmentFormDialogContext {
  mode: 'create' | 'edit';
  appointment?: Appointment;
  initialDate: string;
  initialTime: string;
  initialDurationMinutes?: number;
  initialTherapistId?: string;
}

export interface AppointmentFormDialogResult {
  saved: boolean;
}

const APPOINTMENT_TYPES: readonly AppointmentType[] = [
  'Primera valoración',
  'Sesión de terapia',
  'Reevaluación',
];

const THERAPY_TYPES: readonly TherapyType[] = [
  'Traumatológica',
  'Deportiva',
  'Neurológica',
  'Electroterapia',
  'Terapia Manual',
];

@Component({
  selector: 'app-appointment-form-dialog',
  imports: [
    FormsModule,
    HlmDialogImports,
    HlmButton,
    HlmInput,
    HlmLabel,
    HlmSelectImports,
    NgIcon,
  ],
  providers: [provideIcons({ lucideAlertCircle, lucideUserPlus })],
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
  protected readonly therapyTypes = THERAPY_TYPES;

  protected readonly isEditMode = this.ctx.mode === 'edit' && Boolean(this.ctx.appointment);
  protected readonly quickPatientMode = signal(false);

  protected readonly selectedPatientId = signal(
    this.ctx.appointment?.patientId ?? this.state.patients()[0]?.id ?? '',
  );
  protected readonly quickName = signal('');
  protected readonly quickCedula = signal('V-');
  protected readonly quickPhone = signal('+58 414 ');

  protected readonly selectedTherapistId = signal(
    this.ctx.appointment?.therapistId ??
      (this.ctx.initialTherapistId && this.ctx.initialTherapistId !== 'all'
        ? this.ctx.initialTherapistId
        : (this.state.therapists()[0]?.id ?? '')),
  );
  protected readonly date = signal(this.ctx.appointment?.date ?? this.ctx.initialDate);
  protected readonly time = signal(this.ctx.appointment?.time ?? this.ctx.initialTime);
  protected readonly durationMinutes = signal(
    this.ctx.appointment?.durationMinutes ?? this.ctx.initialDurationMinutes ?? 60,
  );
  protected readonly appointmentType = signal<AppointmentType>(
    this.ctx.appointment?.type ?? 'Sesión de terapia',
  );
  protected readonly therapyType = signal<TherapyType>(
    this.ctx.appointment?.therapyType ?? 'Traumatológica',
  );
  protected readonly notes = signal(this.ctx.appointment?.notes ?? '');
  protected readonly formError = signal<string | null>(null);

  protected readonly computedEndTime = computed(() =>
    addMinutesToTime(this.time(), this.durationMinutes()),
  );

  protected readonly hasScheduleConflict = computed(() =>
    this.state.hasAppointmentConflict({
      therapistId: this.selectedTherapistId(),
      date: this.date() || this.ctx.initialDate,
      time: this.time(),
      durationMinutes: this.durationMinutes(),
      excludeAppointmentId: this.ctx.appointment?.id,
    }),
  );

  protected readonly patientItemToString = (id: string): string => {
    const p = this.state.getPatientById(id);
    return p ? `${p.fullName} (${p.cedula})` : 'Seleccionar paciente';
  };

  protected readonly therapistItemToString = (id: string): string => {
    const t = this.state.getTherapistById(id);
    return t ? `${t.fullName} — ${t.specialty}` : 'Seleccionar fisioterapeuta';
  };

  protected readonly durationItemToString = (value: number): string =>
    this.durationOptions.find((d) => d.value === value)?.label ?? `${value} min`;

  protected toggleQuickPatient(): void {
    this.quickPatientMode.update((v) => !v);
    this.formError.set(null);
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
    if (resolved) this.appointmentType.set(resolved);
  }

  protected onTherapyTypeChange(value: TherapyType | TherapyType[] | null | undefined): void {
    const resolved = Array.isArray(value) ? value[0] : value;
    if (resolved) this.therapyType.set(resolved);
  }

  protected cancel(): void {
    this.dialogRef.close({ saved: false });
  }

  protected submit(): void {
    this.formError.set(null);
    if (this.hasScheduleConflict()) return;

    let patientId = this.selectedPatientId();
    if (!this.isEditMode && this.quickPatientMode()) {
      if (!this.quickName().trim() || !this.quickCedula().trim() || !this.quickPhone().trim()) {
        this.formError.set('Completa nombre, cédula y teléfono para registrar al paciente.');
        return;
      }
      const createdPatient = this.state.quickCreatePatient({
        fullName: this.quickName(),
        cedula: this.quickCedula(),
        phone: this.quickPhone(),
      });
      patientId = createdPatient.id;
    }

    if (!patientId) {
      this.formError.set('Selecciona un paciente válido.');
      return;
    }

    const payload = {
      patientId,
      therapistId: this.selectedTherapistId(),
      date: this.date() || this.ctx.initialDate,
      time: this.time(),
      durationMinutes: this.durationMinutes(),
      type: this.appointmentType(),
      therapyType: this.therapyType(),
      notes: this.notes(),
    };

    if (this.isEditMode && this.ctx.appointment) {
      const result = this.state.updateAppointment(this.ctx.appointment.id, payload);
      if (!result.ok) {
        this.formError.set(result.error ?? 'No se pudo reprogramar la cita.');
        return;
      }
    } else {
      this.state.addAppointment(payload);
    }

    this.dialogRef.close({ saved: true });
  }
}
