import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppointmentType, TherapyType } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';

const TIME_SLOTS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
];

const APPOINTMENT_TYPES: AppointmentType[] = [
  'Primera valoración',
  'Sesión de terapia',
  'Reevaluación',
];

const THERAPY_TYPES: TherapyType[] = [
  'Traumatológica',
  'Deportiva',
  'Neurológica',
  'Electroterapia',
  'Terapia Manual',
];

@Component({
  selector: 'app-new-appointment-modal',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './new-appointment-modal.component.html',
})
export class NewAppointmentModalComponent {
  protected readonly state = inject(ClinicStateService);

  readonly initialDate = input.required<string>();
  readonly initialTime = input<string>('09:00');
  readonly close = output<void>();
  readonly created = output<void>();

  protected readonly timeSlots = TIME_SLOTS;
  protected readonly appointmentTypes = APPOINTMENT_TYPES;
  protected readonly therapyTypes = THERAPY_TYPES;

  protected readonly quickPatientMode = signal(false);
  protected readonly selectedPatientId = signal(this.state.patients()[0]?.id ?? '');
  protected readonly quickName = signal('');
  protected readonly quickCedula = signal('V-');
  protected readonly quickPhone = signal('+58 414 ');

  protected readonly selectedTherapistId = signal(this.state.therapists()[0]?.id ?? '');
  protected readonly date = signal('');
  protected readonly time = signal('09:00');
  protected readonly appointmentType = signal<AppointmentType>('Sesión de terapia');
  protected readonly therapyType = signal<TherapyType>('Traumatológica');
  protected readonly notes = signal('');
  protected readonly formError = signal<string | null>(null);

  protected readonly hasScheduleConflict = computed(() => {
    const d = this.date() || this.initialDate();
    const t = this.time();
    const thId = this.selectedTherapistId();
    return this.state
      .appointments()
      .some(
        (a) =>
          a.date === d &&
          a.time === t &&
          a.therapistId === thId &&
          a.status !== 'Cancelada',
      );
  });

  ngOnInit(): void {
    this.date.set(this.initialDate());
    this.time.set(this.initialTime());
  }

  protected toggleQuickPatient(): void {
    this.quickPatientMode.update((v) => !v);
    this.formError.set(null);
  }

  protected submit(): void {
    this.formError.set(null);
    if (this.hasScheduleConflict()) return;

    let patientId = this.selectedPatientId();
    if (this.quickPatientMode()) {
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

    this.state.addAppointment({
      patientId,
      therapistId: this.selectedTherapistId(),
      date: this.date() || this.initialDate(),
      time: this.time(),
      type: this.appointmentType(),
      therapyType: this.therapyType(),
      notes: this.notes(),
    });

    this.created.emit();
  }
}
