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
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-apt-title"
    >
      <div class="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div class="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="new-apt-title" class="text-lg font-semibold text-slate-900">Nueva Cita</h2>
            <p class="text-xs text-slate-500">Agendar cita con validación automática de disponibilidad</p>
          </div>
          <button
            type="button"
            (click)="close.emit()"
            class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar modal"
          >
            <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form (ngSubmit)="submit()" class="space-y-4 p-6">
          <!-- Paciente existente o creación rápida -->
          <div>
            <div class="mb-1.5 flex items-center justify-between">
              <label for="apt-patient" class="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Paciente
              </label>
              <button
                type="button"
                (click)="toggleQuickPatient()"
                class="text-xs font-medium text-[#0F766E] hover:underline"
              >
                @if (quickPatientMode()) {
                  Seleccionar existente
                } @else {
                  + Creación rápida
                }
              </button>
            </div>

            @if (!quickPatientMode()) {
              <select
                id="apt-patient"
                [ngModel]="selectedPatientId()"
                (ngModelChange)="selectedPatientId.set($event)"
                name="patientId"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                @for (p of state.patients(); track p.id) {
                  <option [value]="p.id">{{ p.fullName }} ({{ p.cedula }})</option>
                }
              </select>
            } @else {
              <div class="grid grid-cols-1 gap-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-2">
                <input
                  type="text"
                  [ngModel]="quickName()"
                  (ngModelChange)="quickName.set($event)"
                  name="quickName"
                  placeholder="Nombre completo"
                  aria-label="Nombre completo del nuevo paciente"
                  class="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <input
                  type="text"
                  [ngModel]="quickCedula()"
                  (ngModelChange)="quickCedula.set($event)"
                  name="quickCedula"
                  placeholder="Cédula (ej. V-22.123.456)"
                  aria-label="Cédula del nuevo paciente"
                  class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <input
                  type="text"
                  [ngModel]="quickPhone()"
                  (ngModelChange)="quickPhone.set($event)"
                  name="quickPhone"
                  placeholder="Teléfono (+58 414 ...)"
                  aria-label="Teléfono del nuevo paciente"
                  class="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            }
          </div>

          <!-- Especialista y Fecha/Hora -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="sm:col-span-3">
              <label for="apt-therapist" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Fisioterapeuta
              </label>
              <select
                id="apt-therapist"
                [ngModel]="selectedTherapistId()"
                (ngModelChange)="selectedTherapistId.set($event)"
                name="therapistId"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                @for (t of state.therapists(); track t.id) {
                  <option [value]="t.id">{{ t.fullName }} — {{ t.specialty }}</option>
                }
              </select>
            </div>

            <div class="sm:col-span-2">
              <label for="apt-date" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Fecha
              </label>
              <input
                id="apt-date"
                type="date"
                [ngModel]="date()"
                (ngModelChange)="date.set($event)"
                name="date"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label for="apt-time" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Hora
              </label>
              <select
                id="apt-time"
                [ngModel]="time()"
                (ngModelChange)="time.set($event)"
                name="time"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                @for (slot of timeSlots; track slot) {
                  <option [value]="slot">{{ slot }}</option>
                }
              </select>
            </div>
          </div>

          <!-- Tipo de cita y Terapia -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label for="apt-type" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tipo de cita
              </label>
              <select
                id="apt-type"
                [ngModel]="appointmentType()"
                (ngModelChange)="appointmentType.set($event)"
                name="appointmentType"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                @for (type of appointmentTypes; track type) {
                  <option [value]="type">{{ type }}</option>
                }
              </select>
            </div>

            <div>
              <label for="apt-therapy" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tipo de terapia
              </label>
              <select
                id="apt-therapy"
                [ngModel]="therapyType()"
                (ngModelChange)="therapyType.set($event)"
                name="therapyType"
                class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                @for (th of therapyTypes; track th) {
                  <option [value]="th">{{ th }}</option>
                }
              </select>
            </div>
          </div>

          <div>
            <label for="apt-notes" class="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Nota breve (opcional)
            </label>
            <input
              id="apt-notes"
              type="text"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
              name="notes"
              placeholder="Ej. Traer resonancia magnética"
              class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <!-- Validación computed de choque horario -->
          @if (hasScheduleConflict()) {
            <div
              role="alert"
              class="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800"
            >
              <svg class="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4m0 4h.01" />
              </svg>
              <span>
                Choque de horario: este fisioterapeuta ya tiene una cita activa el {{ date() }} a las {{ time() }}.
              </span>
            </div>
          }

          @if (formError()) {
            <p role="alert" class="text-xs font-medium text-rose-700">{{ formError() }}</p>
          }

          <div class="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              (click)="close.emit()"
              class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="hasScheduleConflict()"
              class="rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirmar Cita
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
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
