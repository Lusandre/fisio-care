import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventClickArg, EventInput } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin, { DateClickArg } from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';
import { StatusBadgeComponent } from '../../components/status-badge/status-badge.component';
import { Appointment, AppointmentStatus } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { NewAppointmentModalComponent } from './new-appointment-modal.component';

const ALL_STATUSES: AppointmentStatus[] = [
  'Pendiente',
  'Confirmada',
  'En sala',
  'Completada',
  'Cancelada',
  'No asistió',
];

const STATUS_EVENT_COLORS: Record<
  AppointmentStatus,
  { bg: string; text: string; border: string }
> = {
  Pendiente: { bg: '#FEF3C7', text: '#92400E', border: '#F59E0B' },
  Confirmada: { bg: '#E0F2FE', text: '#075985', border: '#0284C7' },
  'En sala': { bg: '#CCFBF1', text: '#0F766E', border: '#0F766E' },
  Completada: { bg: '#D1FAE5', text: '#065F46', border: '#10B981' },
  Cancelada: { bg: '#F1F5F9', text: '#475569', border: '#94A3B8' },
  'No asistió': { bg: '#FFE4E6', text: '#9F1239', border: '#F43F5E' },
};

@Component({
  selector: 'app-agenda',
  imports: [
    FormsModule,
    FullCalendarModule,
    StatusBadgeComponent,
    NewAppointmentModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">Agenda del Día</h1>
          <p class="text-sm text-slate-500">
            Calendario clínico interactivo · Haz clic en un bloque libre para agendar o en una cita para gestionar
          </p>
        </div>

        <div class="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
          <div class="w-full sm:w-auto">
            <label for="therapist-filter" class="sr-only">Filtrar por fisioterapeuta</label>
            <select
              id="therapist-filter"
              [ngModel]="selectedTherapistId()"
              (ngModelChange)="selectedTherapistId.set($event)"
              class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-xs focus:border-[#0F766E] focus:outline-none sm:w-auto"
            >
              <option value="all">Todos los especialistas</option>
              @for (t of state.therapists(); track t.id) {
                <option [value]="t.id">{{ t.fullName }} ({{ t.specialty }})</option>
              }
            </select>
          </div>

          <button
            type="button"
            (click)="openNewModal(state.todayIso, '09:00')"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 sm:w-auto"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Nueva Cita
          </button>
        </div>
      </div>

      <!-- Resumen rápido de hoy -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Citas hoy</p>
          <p class="mt-1 text-xl font-bold text-slate-900">{{ todayAppointments().length }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">En sala</p>
          <p class="mt-1 text-xl font-bold text-[#0F766E]">{{ countTodayByStatus('En sala') }}</p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Confirmadas / Pend.</p>
          <p class="mt-1 text-xl font-bold text-sky-700">
            {{ countTodayByStatus('Confirmada') + countTodayByStatus('Pendiente') }}
          </p>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <p class="text-xs font-medium text-slate-500">Completadas</p>
          <p class="mt-1 text-xl font-bold text-emerald-700">{{ countTodayByStatus('Completada') }}</p>
        </div>
      </div>

      <!-- Leyenda de estados -->
      <div class="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        @for (st of allStatuses; track st) {
          <span class="inline-flex items-center gap-1.5">
            <span
              class="size-2.5 rounded-full"
              [style.backgroundColor]="statusColor(st).border"
              aria-hidden="true"
            ></span>
            {{ st }}
          </span>
        }
      </div>

      <!-- FullCalendar Spartan-style -->
      <section
        aria-label="Calendario de citas"
        class="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <full-calendar [options]="calendarOptions()" />
      </section>
    </div>

    <!-- Modal Nueva Cita -->
    @if (showNewModal()) {
      <app-new-appointment-modal
        [initialDate]="modalInitialDate()"
        [initialTime]="modalInitialTime()"
        (close)="showNewModal.set(false)"
        (created)="showNewModal.set(false)"
      />
    }

    <!-- Modal Detalle y Acciones Rápidas de Cita -->
    @if (selectedAppointment(); as apt) {
      @let patient = state.getPatientById(apt.patientId);
      @let therapist = state.getTherapistById(apt.therapistId);

      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apt-detail-title"
      >
        <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div class="flex items-start justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <div class="flex items-center gap-2">
                <h2 id="apt-detail-title" class="text-lg font-bold text-slate-900">
                  {{ patient?.fullName ?? 'Paciente' }}
                </h2>
              </div>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ patient?.cedula }} · {{ patient?.phone }}
              </p>
            </div>

            <button
              type="button"
              (click)="selectedAppointmentId.set(null)"
              class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Cerrar detalle de cita"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="space-y-4 p-6">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">
                {{ apt.date }} · {{ apt.time }}
              </span>
              <app-status-badge [status]="apt.status" />
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1">
              <p><strong class="text-slate-700">Especialista:</strong> {{ therapist?.fullName }}</p>
              <p><strong class="text-slate-700">Tipo:</strong> {{ apt.type }} ({{ apt.therapyType }})</p>
              @if (apt.notes) {
                <p><strong class="text-slate-700">Nota:</strong> {{ apt.notes }}</p>
              }
              @if (patient?.activePackage; as pkg) {
                <p class="pt-1 font-semibold text-[#0F766E]">
                  Paquete activo: {{ pkg.remainingSessions }} de {{ pkg.totalSessions }} sesiones disponibles
                </p>
              }
            </div>

            <!-- Cambio de estado con un clic -->
            <div>
              <span class="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Cambiar estado (1 clic)
              </span>
              <div class="grid grid-cols-3 gap-1.5">
                @for (st of allStatuses; track st) {
                  <button
                    type="button"
                    (click)="onStatusChange(apt.id, st)"
                    [class]="
                      apt.status === st
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    "
                    class="rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors"
                  >
                    {{ st }}
                  </button>
                }
              </div>
              <p class="mt-1.5 text-[11px] text-slate-400">
                Al marcar "Completada" o "No asistió" se descuenta 1 sesión si tiene paquete activo.
              </p>
            </div>

            <!-- Acciones principales -->
            <div class="flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row">
              @if (patient) {
                <a
                  [href]="whatsAppReminderUrl(apt, patient.phone, patient.fullName, therapist?.fullName ?? '')"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Recordar por WhatsApp
                </a>
              }
              <button
                type="button"
                (click)="startSession(apt.id)"
                class="flex-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Iniciar Atención
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class AgendaComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly stationService = inject(PhysioStationService);
  private readonly router = inject(Router);

  protected readonly allStatuses = ALL_STATUSES;
  protected readonly selectedTherapistId = signal<string>('all');
  protected readonly showNewModal = signal(false);
  protected readonly modalInitialDate = signal(this.state.todayIso);
  protected readonly modalInitialTime = signal('09:00');
  protected readonly selectedAppointmentId = signal<string | null>(null);

  protected readonly filteredAppointments = computed(() => {
    const therapistId = this.selectedTherapistId();
    return this.state
      .appointments()
      .filter((a) => therapistId === 'all' || a.therapistId === therapistId);
  });

  protected readonly todayAppointments = computed(() =>
    this.filteredAppointments().filter((a) => a.date === this.state.todayIso),
  );

  protected readonly selectedAppointment = computed(() => {
    const id = this.selectedAppointmentId();
    if (!id) return null;
    return this.state.appointments().find((a) => a.id === id) ?? null;
  });

  protected readonly calendarEvents = computed<EventInput[]>(() =>
    this.filteredAppointments().map((apt) => {
      const patient = this.state.getPatientById(apt.patientId);
      const therapist = this.state.getTherapistById(apt.therapistId);
      const colors = STATUS_EVENT_COLORS[apt.status];
      const start = `${apt.date}T${apt.time}:00`;
      const endHour = String(Number(apt.time.split(':')[0]) + 1).padStart(2, '0');
      const end = `${apt.date}T${endHour}:00:00`;

      return {
        id: apt.id,
        title: `${patient?.fullName ?? 'Paciente'} · ${therapist?.avatarInitials ?? ''}`,
        start,
        end,
        backgroundColor: colors.bg,
        borderColor: colors.border,
        textColor: colors.text,
      };
    }),
  );

  protected readonly calendarOptions = computed<CalendarOptions>(() => ({
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    locale: esLocale,
    initialView: 'timeGridWeek',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay',
    },
    buttonText: {
      today: 'Hoy',
      month: 'Mes',
      week: 'Semana',
      day: 'Día',
    },
    slotMinTime: '08:00:00',
    slotMaxTime: '18:00:00',
    slotDuration: '01:00:00',
    allDaySlot: false,
    nowIndicator: true,
    height: 'auto',
    weekends: false,
    firstDay: 1,
    events: this.calendarEvents(),
    dateClick: (arg) => this.handleDateClick(arg),
    eventClick: (arg) => this.handleEventClick(arg),
  }));

  protected statusColor(status: AppointmentStatus) {
    return STATUS_EVENT_COLORS[status];
  }

  protected countTodayByStatus(status: AppointmentStatus): number {
    return this.todayAppointments().filter((a) => a.status === status).length;
  }

  protected openNewModal(date: string, time: string): void {
    this.modalInitialDate.set(date);
    this.modalInitialTime.set(time);
    this.showNewModal.set(true);
  }

  private handleDateClick(arg: DateClickArg): void {
    const iso = arg.dateStr;
    const datePart = iso.slice(0, 10);
    let timePart = '09:00';
    if (iso.includes('T')) {
      const hour = iso.slice(11, 13);
      const numHour = Number(hour);
      if (numHour >= 8 && numHour <= 17) {
        timePart = `${hour}:00`;
      }
    }
    this.openNewModal(datePart, timePart);
  }

  private handleEventClick(arg: EventClickArg): void {
    this.selectedAppointmentId.set(arg.event.id);
  }

  protected onStatusChange(appointmentId: string, status: AppointmentStatus): void {
    this.state.updateAppointmentStatus(appointmentId, status);
  }

  protected whatsAppReminderUrl(
    apt: Appointment,
    phone: string,
    patientName: string,
    therapistName: string,
  ): string {
    const msg = `Hola ${patientName}, te recordamos tu cita de fisioterapia en FisioCare para el ${apt.date} a las ${apt.time} con ${therapistName}. ¡Te esperamos!`;
    return this.state.buildWhatsAppUrl(phone, msg);
  }

  protected startSession(appointmentId: string): void {
    this.selectedAppointmentId.set(null);
    this.stationService.startFromAppointment(appointmentId);
    void this.router.navigate(['/estacion']);
  }
}
