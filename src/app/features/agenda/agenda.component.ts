import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import {
  CalendarOptions,
  DateSelectArg,
  DatesSetArg,
  EventClickArg,
  EventDropArg,
  EventHoveringArg,
  EventInput,
} from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin, { EventResizeDoneArg } from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideAlertCircle, lucidePlus, lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { AuthService } from '../../core/auth/auth.service';
import { Appointment, AppointmentStatus } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { addDaysIso, nextWeekdayIso } from '../../shared/utils/date.utils';
import {
  AppointmentEventExtendedProps,
  CalendarViewType,
  addMinutesToTime,
  formatLocalIsoDate,
  formatLocalTime,
  getTherapistColor,
} from './components/agenda-models';
import {
  AgendaStatusCounts,
  AgendaToolbarComponent,
} from './components/agenda-toolbar/agenda-toolbar.component';
import {
  AppointmentDetailDialogComponent,
  AppointmentDetailDialogContext,
  AppointmentDetailDialogResult,
} from './components/appointment-detail-dialog/appointment-detail-dialog.component';
import {
  AppointmentFormDialogComponent,
  AppointmentFormDialogContext,
  AppointmentFormDialogResult,
} from './components/appointment-form-dialog/appointment-form-dialog.component';

@Component({
  selector: 'app-agenda',
  imports: [
    FullCalendarModule,
    HlmCardImports,
    HlmButton,
    HlmSelectImports,
    NgIcon,
    AgendaToolbarComponent,
  ],
  providers: [provideIcons({ lucideAlertCircle, lucidePlus, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda.component.html',
})
export class AgendaComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly auth = inject(AuthService);
  private readonly stationService = inject(PhysioStationService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly router = inject(Router);

  private readonly calendarRef = viewChild(FullCalendarComponent);

  private readonly initialViewMode: CalendarViewType =
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'timeGridDay' : 'timeGridWeek';

  protected readonly currentView = signal<CalendarViewType>(this.initialViewMode);
  protected readonly calendarTitle = signal<string>('Agenda Clínica');
  protected readonly selectedTherapistId = signal<string>('all');
  protected readonly selectedStatusFilter = signal<AppointmentStatus | null>(null);
  protected readonly visibleRange = signal<{ start: string; end: string } | null>(null);
  protected readonly rescheduleError = signal<string | null>(null);

  protected readonly isReadOnlySchedule = computed(() => {
    const role = this.auth.role();
    return role === 'fisioterapeuta' || role === 'pasante';
  });

  protected readonly selectedTherapistColor = computed<string | null>(() => {
    const id = this.selectedTherapistId();
    if (!id || id === 'all') return null;
    return getTherapistColor(id, this.state.therapists()).dot;
  });

  protected readonly therapistItemToString = (id: string): string => {
    if (id === 'all') return 'Todos los fisios';
    return this.state.therapists().find((t) => t.id === id)?.fullName ?? 'Todos los fisios';
  };

  protected therapistColor(id: string): string {
    return getTherapistColor(id, this.state.therapists()).dot;
  }

  protected onSelectTherapist(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? (value[0] ?? 'all') : (value ?? 'all');
    this.selectedTherapistId.set(resolved);
  }

  protected readonly filteredAppointments = computed(() => {
    if (this.isReadOnlySchedule()) {
      const myId = this.auth.profile()?.id;
      return this.state.appointments().filter((a) => !myId || a.therapistId === myId);
    }
    const therapistId = this.selectedTherapistId();
    return this.state
      .appointments()
      .filter((a) => therapistId === 'all' || a.therapistId === therapistId);
  });

  protected readonly visibleAppointments = computed(() => {
    const range = this.visibleRange();
    return this.filteredAppointments().filter(
      (apt) => !range || (apt.date >= range.start && apt.date <= range.end),
    );
  });

  protected readonly todayAppointments = computed(() =>
    this.filteredAppointments().filter((a) => a.date === this.state.todayIso),
  );

  protected readonly statusCounts = computed<AgendaStatusCounts>(() => {
    const visible = this.visibleAppointments();
    let pending = 0;
    let confirmed = 0;
    let inRoom = 0;
    let completed = 0;
    let noShow = 0;
    let canceled = 0;
    for (const apt of visible) {
      if (apt.status === 'Pendiente') pending++;
      else if (apt.status === 'Confirmada') confirmed++;
      else if (apt.status === 'En sala') inRoom++;
      else if (apt.status === 'Completada') completed++;
      else if (apt.status === 'No asistió') noShow++;
      else if (apt.status === 'Cancelada') canceled++;
    }
    return { total: visible.length, pending, confirmed, inRoom, completed, noShow, canceled };
  });

  protected readonly calendarEvents = computed<EventInput[]>(() => {
    const therapists = this.state.therapists();
    const statusFilter = this.selectedStatusFilter();

    return this.visibleAppointments()
      .filter((apt) => statusFilter === null || apt.status === statusFilter)
      .map((apt) => {
        const patient = this.state.getPatientById(apt.patientId);
        const therapist = this.state.getTherapistById(apt.therapistId);
        const colors = getTherapistColor(apt.therapistId, therapists);
        const duration = apt.durationMinutes ?? 60;
        const endTime = addMinutesToTime(apt.time, duration);
        const isCanceled = apt.status === 'Cancelada';
        const isFinished =
          apt.status === 'Completada' ||
          apt.status === 'Cancelada' ||
          apt.status === 'No asistió';
        const isEditableEvent = !this.isReadOnlySchedule() && !isFinished;
        const useMutedStyle = isCanceled;

        const extendedProps: AppointmentEventExtendedProps = {
          appointmentId: apt.id,
          patientName: patient?.fullName ?? 'Paciente',
          therapistName: therapist?.fullName ?? 'Sin asignar',
          therapistInitials: therapist?.avatarInitials ?? 'FC',
          status: apt.status,
          timeRange: `${apt.time}–${endTime}`,
          sessionCounter: null,
          dotColor: colors.dot,
        };

        const classNames: string[] = [];
        if (isCanceled) classNames.push('line-through');
        if (useMutedStyle) classNames.push('opacity-55');

        return {
          id: apt.id,
          title: extendedProps.patientName,
          start: `${apt.date}T${apt.time}:00`,
          end: `${apt.date}T${endTime}:00`,
          editable: isEditableEvent,
          startEditable: isEditableEvent,
          durationEditable: isEditableEvent,
          backgroundColor: useMutedStyle ? 'var(--muted)' : colors.bg,
          borderColor: useMutedStyle ? 'var(--border)' : colors.border,
          textColor: useMutedStyle ? 'var(--muted-foreground)' : colors.text,
          classNames,
          extendedProps,
        };
      });
  });

  protected readonly calendarOptions = computed<CalendarOptions>(() => {
    const readOnly = this.isReadOnlySchedule();
    return {
      plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
      locale: esLocale,
      initialView: this.initialViewMode,
      headerToolbar: false,
      slotMinTime: '07:00:00',
      slotMaxTime: '16:00:00',
      slotDuration: '00:30:00',
      allDaySlot: false,
      weekends: false,
      firstDay: 1,
      nowIndicator: true,
      eventDisplay: 'block',
      selectable: !readOnly,
      selectMirror: !readOnly,
      editable: !readOnly,
      eventOverlap: true,
      height: 'auto',
      expandRows: true,
      datesSet: (arg) => this.handleDatesSet(arg),
      select: (arg) => this.handleGridSelect(arg),
      eventClick: (arg) => this.handleEventClick(arg),
      eventDrop: (arg) => this.handleEventDrop(arg),
      eventResize: (arg) => this.handleEventResize(arg),
      eventMouseEnter: (arg) => this.handleEventMouseEnter(arg),
      eventMouseLeave: (arg) => this.handleEventMouseLeave(arg),
    };
  });

  protected countTodayByStatus(status: AppointmentStatus): number {
    return this.todayAppointments().filter((a) => a.status === status).length;
  }

  protected toggleStatusFilter(status: AppointmentStatus | null): void {
    if (status === null) {
      this.selectedStatusFilter.set(null);
      return;
    }
    this.selectedStatusFilter.update((current) => (current === status ? null : status));
  }

  protected onGoToday(): void {
    this.calendarRef()?.getApi().today();
  }

  protected onGoPrev(): void {
    this.calendarRef()?.getApi().prev();
  }

  protected onGoNext(): void {
    this.calendarRef()?.getApi().next();
  }

  protected onViewChange(view: CalendarViewType): void {
    this.currentView.set(view);
    this.calendarRef()?.getApi().changeView(view);
  }

  protected openCreateDialog(
    initialDate = nextWeekdayIso(this.state.todayIso),
    initialTime = '09:00',
    initialDurationMinutes = 120,
  ): void {
    const safeDate = nextWeekdayIso(initialDate);
    this.rescheduleError.set(null);
    this.dialogService.open<AppointmentFormDialogResult, AppointmentFormDialogContext>(
      AppointmentFormDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          mode: 'create',
          initialDate: safeDate,
          initialTime,
          initialDurationMinutes,
          initialTherapistId: this.selectedTherapistId(),
        },
      },
    );
  }

  private openEditDialog(appointment: Appointment): void {
    this.rescheduleError.set(null);
    this.dialogService.open<AppointmentFormDialogResult, AppointmentFormDialogContext>(
      AppointmentFormDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          mode: 'edit',
          appointment,
          initialDate: appointment.date,
          initialTime: appointment.time,
          initialDurationMinutes: appointment.durationMinutes ?? 60,
          initialTherapistId: appointment.therapistId,
        },
      },
    );
  }

  private openFollowUpDialog(appointment: Appointment): void {
    const baseDate =
      appointment.date > this.state.todayIso ? appointment.date : this.state.todayIso;
    const nextDate = nextWeekdayIso(addDaysIso(baseDate, 1));
    this.rescheduleError.set(null);
    this.dialogService.open<AppointmentFormDialogResult, AppointmentFormDialogContext>(
      AppointmentFormDialogComponent,
      {
        contentClass:
          'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
        context: {
          mode: 'create',
          initialDate: nextDate,
          initialTime: appointment.time,
          initialDurationMinutes: appointment.durationMinutes ?? 60,
          initialTherapistId: appointment.therapistId,
          initialPatientId: appointment.patientId,
        },
      },
    );
  }

  private handleDatesSet(arg: DatesSetArg): void {
    this.calendarTitle.set(arg.view.title);
    const viewType = arg.view.type as CalendarViewType;
    if (
      viewType === 'timeGridWeek' ||
      viewType === 'timeGridDay' ||
      viewType === 'dayGridMonth'
    ) {
      this.currentView.set(viewType);
    }
    this.visibleRange.set({
      start: arg.startStr.slice(0, 10),
      end: arg.endStr.slice(0, 10),
    });
  }

  private handleGridSelect(arg: DateSelectArg): void {
    arg.view.calendar.unselect();
    if (this.isReadOnlySchedule()) return;
    const date = formatLocalIsoDate(arg.start);
    const time = arg.allDay ? '09:00' : formatLocalTime(arg.start);
    const diffMin = Math.round((arg.end.getTime() - arg.start.getTime()) / 60_000);
    const duration = arg.allDay || diffMin <= 30 ? 120 : Math.min(Math.max(diffMin, 30), 240);
    this.openCreateDialog(date, time, duration);
  }

  private handleEventClick(arg: EventClickArg): void {
    const dialogRef = this.dialogService.open<
      AppointmentDetailDialogResult,
      AppointmentDetailDialogContext
    >(AppointmentDetailDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[480px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
      context: { appointmentId: arg.event.id },
    });

    dialogRef.closed$.subscribe((result) => {
      if (!result) return;
      if (result.action === 'edit') {
        this.openEditDialog(result.appointment);
      } else if (result.action === 'scheduleFollowUp') {
        this.openFollowUpDialog(result.appointment);
      } else if (result.action === 'startSession') {
        this.stationService.startFromAppointment(result.appointmentId);
        void this.router.navigate(['/estacion']);
      } else if (result.action === 'viewPatient') {
        this.state.selectedPatientId.set(result.patientId);
        void this.router.navigate(['/pacientes']);
      } else if (result.action === 'openCashier') {
        this.state.selectedPatientId.set(result.patientId);
        void this.router.navigate(['/caja']);
      }
    });
  }

  private handleEventDrop(info: EventDropArg): void {
    this.applyCalendarDragChange(info.event.id, info.event.start, info.event.end, () =>
      info.revert(),
    );
  }

  private handleEventResize(info: EventResizeDoneArg): void {
    this.applyCalendarDragChange(info.event.id, info.event.start, info.event.end, () =>
      info.revert(),
    );
  }

  private async applyCalendarDragChange(
    appointmentId: string,
    start: Date | null,
    end: Date | null,
    revert: () => void,
  ): Promise<void> {
    this.rescheduleError.set(null);
    if (!start) {
      revert();
      return;
    }

    const date = formatLocalIsoDate(start);
    const time = formatLocalTime(start);
    const durationMinutes = end
      ? Math.max(30, Math.round((end.getTime() - start.getTime()) / 60_000))
      : undefined;

    const result = await this.state.rescheduleAppointment(appointmentId, {
      date,
      time,
      durationMinutes,
    });

    if (!result.ok) {
      revert();
      this.rescheduleError.set(
        result.error ?? 'No se pudo reprogramar la cita en ese horario.',
      );
    }
  }

  private handleEventMouseEnter(arg: EventHoveringArg): void {
    const harness = arg.el.closest('.fc-timegrid-event-harness') as HTMLElement | null;
    const container = harness?.parentElement;
    if (!harness || !container) return;

    const targetRect = harness.getBoundingClientRect();
    const overlapping = Array.from(container.children).filter(
      (el): el is HTMLElement =>
        el.classList.contains('fc-timegrid-event-harness') &&
        (() => {
          const r = el.getBoundingClientRect();
          return r.top < targetRect.bottom - 2 && r.bottom > targetRect.top + 2;
        })(),
    );

    if (overlapping.length < 2) return;

    for (const el of overlapping) {
      if (el.dataset['origLeft'] === undefined) {
        el.dataset['origLeft'] = el.style.left;
        el.dataset['origRight'] = el.style.right;
        el.dataset['origZ'] = el.style.zIndex;
      }
    }

    overlapping.sort(
      (a, b) =>
        parseFloat(a.dataset['origLeft'] || '0') -
        parseFloat(b.dataset['origLeft'] || '0'),
    );

    const restWidth = 20 / (overlapping.length - 1);
    let cursor = 0;

    for (const el of overlapping) {
      const width = el === harness ? 80 : restWidth;
      const leftPct = cursor;
      const rightPct = Math.max(0, 100 - (cursor + width));
      el.style.left = `${leftPct.toFixed(2)}%`;
      el.style.right = `${rightPct.toFixed(2)}%`;
      el.style.zIndex = el === harness ? '20' : (el.dataset['origZ'] || '1');
      cursor += width;
    }
  }

  private handleEventMouseLeave(arg: EventHoveringArg): void {
    const harness = arg.el.closest('.fc-timegrid-event-harness') as HTMLElement | null;
    const container = harness?.parentElement;
    if (!container) return;

    for (const el of Array.from(container.children)) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.dataset['origLeft'] !== undefined) {
        el.style.left = el.dataset['origLeft'];
        el.style.right = el.dataset['origRight'] ?? '';
        el.style.zIndex = el.dataset['origZ'] ?? '';
        delete el.dataset['origLeft'];
        delete el.dataset['origRight'];
        delete el.dataset['origZ'];
      }
    }
  }
}
