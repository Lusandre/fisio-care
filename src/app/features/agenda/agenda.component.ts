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
  templateUrl: './agenda.component.html',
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
