import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import {
  CalendarOptions,
  DateSelectArg,
  DatesSetArg,
  EventClickArg,
  EventDropArg,
  EventHoveringArg,
  EventInput,
  EventMountArg,
} from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin, { EventResizeDoneArg } from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCheckCircle2,
  lucidePlus,
  lucideUndo2,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { AuthService } from '../../core/auth/auth.service';
import { Appointment, AppointmentStatus } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { PhysioStationService } from '../../services/physio-station.service';
import { addDaysIso, nextWeekdayIso } from '../../shared/utils/date.utils';
import {
  ALL_APPOINTMENT_STATUSES,
  AppointmentEventExtendedProps,
  CLINIC_CLOSE_MINUTES,
  CLINIC_TOTAL_BEDS,
  CalendarViewType,
  DEFAULT_APPOINTMENT_DURATION_MINUTES,
  addMinutesToTime,
  countConcurrentClinicAppointments,
  formatLocalIsoDate,
  formatLocalTime,
  getMaxDurationMinutesForStart,
  getStatusDotClass,
  getTherapistColor,
  parseTimeToMinutes,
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
    HlmSpinner,
    NgIcon,
    AgendaToolbarComponent,
  ],
  providers: [
    provideIcons({
      lucideAlertCircle,
      lucideCheckCircle2,
      lucidePlus,
      lucideUndo2,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
    '(window:resize)': 'onWindowResize()',
  },
  templateUrl: './agenda.component.html',
})
export class AgendaComponent implements OnDestroy {
  protected readonly state = inject(ClinicStateService);
  private readonly auth = inject(AuthService);
  private readonly stationService = inject(PhysioStationService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly calendarRef = viewChild(FullCalendarComponent);
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private searchUrlTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly eventFocusCleanup = new WeakMap<HTMLElement, () => void>();
  private lastViewportMobile =
    typeof window !== 'undefined' ? window.innerWidth < 768 : false;

  protected readonly totalBeds = CLINIC_TOTAL_BEDS;

  private readonly initialQueryParams = this.route.snapshot.queryParamMap;

  private readonly initialViewMode: CalendarViewType = (() => {
    const param = this.initialQueryParams.get('view');
    if (param === 'timeGridWeek' || param === 'timeGridDay' || param === 'dayGridMonth') {
      return param;
    }
    return typeof window !== 'undefined' && window.innerWidth < 768
      ? 'timeGridDay'
      : 'timeGridWeek';
  })();

  private readonly initialDateParam: string | undefined = (() => {
    const param = this.initialQueryParams.get('date');
    return param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : undefined;
  })();

  protected readonly currentView = signal<CalendarViewType>(this.initialViewMode);
  protected readonly currentAnchorDate = signal<string | null>(this.initialDateParam ?? null);
  protected readonly calendarTitle = signal<string>('Agenda Clínica');
  protected readonly selectedTherapistId = signal<string>(
    this.initialQueryParams.get('therapist') || 'all',
  );
  protected readonly selectedStatusFilter = signal<AppointmentStatus | null>(
    (() => {
      const param = this.initialQueryParams.get('status');
      return param && (ALL_APPOINTMENT_STATUSES as readonly string[]).includes(param)
        ? (param as AppointmentStatus)
        : null;
    })(),
  );
  protected readonly searchQuery = signal<string>(this.initialQueryParams.get('q') ?? '');
  private readonly debouncedSearchQuery = signal<string>(this.initialQueryParams.get('q') ?? '');
  protected readonly visibleRange = signal<{ start: string; end: string } | null>(null);
  protected readonly rescheduleError = signal<string | null>(null);
  protected readonly reschedulingId = signal<string | null>(null);
  protected readonly feedbackMessage = signal<string | null>(null);
  protected readonly lastUndoableMove = signal<{
    appointmentId: string;
    date: string;
    time: string;
    durationMinutes?: number;
  } | null>(null);
  protected readonly undoingMove = signal(false);

  constructor() {
    // Debounce de búsqueda antes de sincronizar URL para evitar navegación en cada tecla
    effect(() => {
      const q = this.searchQuery().trim();
      if (this.searchUrlTimer) clearTimeout(this.searchUrlTimer);
      this.searchUrlTimer = setTimeout(() => {
        this.debouncedSearchQuery.set(q);
        this.searchUrlTimer = null;
      }, 250);
    });

    // Persistir fecha, vista y filtros en la URL para no perder contexto al ir a Ficha/Caja/Estación
    effect(() => {
      const view = this.currentView();
      const date = this.currentAnchorDate();
      const therapist = this.isReadOnlySchedule() ? null : this.selectedTherapistId();
      const status = this.selectedStatusFilter();
      const q = this.debouncedSearchQuery();

      void this.router.navigate([], {
        relativeTo: this.route,
        replaceUrl: true,
        queryParams: {
          view,
          date: date || null,
          therapist: therapist && therapist !== 'all' ? therapist : null,
          status: status || null,
          q: q || null,
        },
      });
    });
  }

  protected readonly isReadOnlySchedule = computed(() => {
    const role = this.auth.role();
    return role === 'fisioterapeuta' || role === 'pasante';
  });

  /** Ocupación real de camillas físicas hoy en toda la clínica (C1–C6) */
  protected readonly activeInRoomBeds = computed(
    () =>
      this.state
        .appointments()
        .filter((a) => a.date === this.state.todayIso && a.status === 'En sala').length,
  );

  protected readonly filteredAppointments = computed(() => {
    const rawQuery = this.searchQuery()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const digitsOnly = rawQuery.replace(/\D/g, '');

    const base = this.isReadOnlySchedule()
      ? (() => {
          const myId = this.auth.profile()?.id;
          return this.state.appointments().filter((a) => !myId || a.therapistId === myId);
        })()
      : (() => {
          const therapistId = this.selectedTherapistId();
          return this.state
            .appointments()
            .filter((a) => therapistId === 'all' || a.therapistId === therapistId);
        })();

    if (!rawQuery) return base;

    return base.filter((apt) => {
      const pat = this.state.getPatientById(apt.patientId);
      if (!pat) return false;
      const normName = pat.fullName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const normCedula = pat.cedula.toLowerCase();
      const normRep = (pat.representativeName ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const digitMatch =
        digitsOnly.length >= 2 &&
        ((pat.documentNumber ?? '').includes(digitsOnly) ||
          (pat.representativeDocumentNumber ?? '').includes(digitsOnly));
      return (
        normName.includes(rawQuery) ||
        normCedula.includes(rawQuery) ||
        normRep.includes(rawQuery) ||
        digitMatch
      );
    });
  });

  protected readonly visibleAppointments = computed(() => {
    const range = this.visibleRange();
    // FullCalendar datesSet.endStr es exclusivo (ej. en vista Día, endStr es el día siguiente)
    return this.filteredAppointments().filter(
      (apt) => !range || (apt.date >= range.start && apt.date < range.end),
    );
  });

  protected readonly hasActiveFilters = computed(
    () =>
      this.selectedStatusFilter() !== null ||
      this.searchQuery().trim().length > 0 ||
      (!this.isReadOnlySchedule() && this.selectedTherapistId() !== 'all'),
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
        const duration = apt.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES;
        const endTime = addMinutesToTime(apt.time, duration);
        const isCanceled = apt.status === 'Cancelada';
        const isInRoom = apt.status === 'En sala';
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
          statusDotClass: getStatusDotClass(apt.status),
          isFirstEvaluation: apt.type === 'Primera valoración',
          timeRange: `${apt.time}–${endTime}`,
          dotColor: colors.dot,
        };

        const classNames: string[] = [];
        if (isCanceled) classNames.push('line-through');
        if (isInRoom) classNames.push('ring-2', 'ring-teal-500/45');
        if (this.reschedulingId() === apt.id) classNames.push('opacity-60', 'animate-pulse');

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
      initialDate: this.initialDateParam,
      headerToolbar: false,
      slotMinTime: '07:00:00',
      slotMaxTime: '16:00:00',
      slotDuration: '00:30:00',
      allDaySlot: false,
      weekends: false,
      firstDay: 1,
      nowIndicator: true,
      eventDisplay: 'block',
      eventInteractive: true,
      dayMaxEvents: 3,
      selectable: !readOnly,
      selectMirror: !readOnly,
      editable: !readOnly,
      eventOverlap: true,
      eventAllow: (dropInfo, draggedEvent) => {
        const targetDate = formatLocalIsoDate(dropInfo.start);
        if (targetDate < this.state.todayIso) {
          return false;
        }
        const origStartMs = draggedEvent?.start?.getTime();
        const isMove = origStartMs === undefined || dropInfo.start.getTime() !== origStartMs;
        if (isMove && dropInfo.start.getTime() < Date.now()) {
          return false;
        }
        // Impedir que la cita cruce de día o exceda el cierre de las 16:00
        if (dropInfo.end) {
          const endDate = formatLocalIsoDate(dropInfo.end);
          if (endDate !== targetDate) {
            return false;
          }
          const endMinutes = parseTimeToMinutes(formatLocalTime(dropInfo.end));
          if (endMinutes > CLINIC_CLOSE_MINUTES) {
            return false;
          }
        }
        return true;
      },
      height: 'auto',
      expandRows: true,
      datesSet: (arg) => this.handleDatesSet(arg),
      select: (arg) => this.handleGridSelect(arg),
      eventClick: (arg) => this.handleEventClick(arg),
      eventDrop: (arg) => this.handleEventDrop(arg),
      eventResize: (arg) => this.handleEventResize(arg),
      eventMouseEnter: (arg) => this.expandOverlappingHarness(arg.el),
      eventMouseLeave: (arg) => this.restoreOverlappingHarness(arg.el),
      eventDidMount: (arg) => this.handleEventDidMount(arg),
      eventWillUnmount: (arg) => this.handleEventWillUnmount(arg),
    };
  });

  protected toggleStatusFilter(status: AppointmentStatus | null): void {
    if (status === null) {
      this.selectedStatusFilter.set(null);
      return;
    }
    this.selectedStatusFilter.update((current) => (current === status ? null : status));
  }

  protected clearAllFilters(): void {
    this.selectedStatusFilter.set(null);
    this.searchQuery.set('');
    if (!this.isReadOnlySchedule()) {
      this.selectedTherapistId.set('all');
    }
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (
      typeof document !== 'undefined' &&
      document.querySelector('[role="dialog"], [role="listbox"], [role="menu"]')
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 't') {
      event.preventDefault();
      this.onGoToday();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.onGoPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.onGoNext();
    } else if (key === 'n' && !this.isReadOnlySchedule()) {
      event.preventDefault();
      this.openCreateDialog();
    }
  }

  protected onWindowResize(): void {
    if (typeof window === 'undefined') return;
    const isMobileNow = window.innerWidth < 768;
    if (isMobileNow === this.lastViewportMobile) return;
    this.lastViewportMobile = isMobileNow;

    const current = this.currentView();
    if (current === 'dayGridMonth') return;
    const nextView: CalendarViewType = isMobileNow ? 'timeGridDay' : 'timeGridWeek';
    if (current !== nextView) {
      this.onViewChange(nextView);
    }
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
    initialDurationMinutes = DEFAULT_APPOINTMENT_DURATION_MINUTES,
  ): void {
    const safeDate = nextWeekdayIso(initialDate);
    const clampedDuration = Math.min(
      initialDurationMinutes,
      getMaxDurationMinutesForStart(initialTime),
    );
    this.rescheduleError.set(null);
    const ref = this.dialogService.open<
      AppointmentFormDialogResult,
      AppointmentFormDialogContext
    >(AppointmentFormDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
      context: {
        mode: 'create',
        initialDate: safeDate,
        initialTime,
        initialDurationMinutes: clampedDuration,
        initialTherapistId: this.selectedTherapistId(),
      },
    });

    ref.closed$.subscribe((result) => {
      if (result?.saved) {
        this.showFeedback('Cita agendada correctamente.');
      }
    });
  }

  private openEditDialog(appointment: Appointment): void {
    this.rescheduleError.set(null);
    const ref = this.dialogService.open<
      AppointmentFormDialogResult,
      AppointmentFormDialogContext
    >(AppointmentFormDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
      context: {
        mode: 'edit',
        appointment,
        initialDate: appointment.date,
        initialTime: appointment.time,
        initialDurationMinutes:
          appointment.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES,
        initialTherapistId: appointment.therapistId,
      },
    });

    ref.closed$.subscribe((result) => {
      if (result?.saved) {
        this.showFeedback('Cita actualizada correctamente.');
      }
    });
  }

  private openFollowUpDialog(appointment: Appointment): void {
    const baseDate =
      appointment.date > this.state.todayIso ? appointment.date : this.state.todayIso;
    const nextDate = nextWeekdayIso(addDaysIso(baseDate, 1));
    this.rescheduleError.set(null);
    const ref = this.dialogService.open<
      AppointmentFormDialogResult,
      AppointmentFormDialogContext
    >(AppointmentFormDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[540px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
      context: {
        mode: 'create',
        initialDate: nextDate,
        initialTime: appointment.time,
        initialDurationMinutes:
          appointment.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES,
        initialTherapistId: appointment.therapistId,
        initialPatientId: appointment.patientId,
      },
    });

    ref.closed$.subscribe((result) => {
      if (result?.saved) {
        this.showFeedback('Próxima cita agendada correctamente.');
      }
    });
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
    const startIso = arg.startStr.slice(0, 10);
    this.visibleRange.set({
      start: startIso,
      end: arg.endStr.slice(0, 10),
    });
    const apiDate = arg.view.calendar.getDate();
    this.currentAnchorDate.set(formatLocalIsoDate(apiDate));
  }

  private handleGridSelect(arg: DateSelectArg): void {
    arg.view.calendar.unselect();
    if (this.isReadOnlySchedule()) return;
    const date = formatLocalIsoDate(arg.start);
    const time = arg.allDay ? '09:00' : formatLocalTime(arg.start);
    const diffMin = Math.round((arg.end.getTime() - arg.start.getTime()) / 60_000);
    const duration =
      arg.allDay || diffMin <= 30
        ? DEFAULT_APPOINTMENT_DURATION_MINUTES
        : Math.min(Math.max(diffMin, 30), 240);
    this.openCreateDialog(date, time, duration);
  }

  private handleEventClick(arg: EventClickArg): void {
    const dialogRef = this.dialogService.open<
      AppointmentDetailDialogResult,
      AppointmentDetailDialogContext
    >(AppointmentDetailDialogComponent, {
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[480px] max-h-[90dvh] overflow-y-auto [scrollbar-gutter:stable] p-4 sm:p-6',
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
    if (this.reschedulingId()) {
      revert();
      return;
    }

    this.rescheduleError.set(null);
    if (!start) {
      revert();
      return;
    }

    const previous = this.state.appointments().find((a) => a.id === appointmentId);
    const date = formatLocalIsoDate(start);
    const time = formatLocalTime(start);
    const isSameStart =
      previous !== undefined && previous.date === date && previous.time === time;

    if (date < this.state.todayIso || (!isSameStart && start.getTime() < Date.now())) {
      revert();
      this.rescheduleError.set('No se puede reprogramar una cita a una fecha u horario pasado.');
      return;
    }
    const durationMinutes = end
      ? Math.max(30, Math.round((end.getTime() - start.getTime()) / 60_000))
      : undefined;
    const effectiveDuration =
      durationMinutes ?? previous?.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES;

    if (effectiveDuration > getMaxDurationMinutesForStart(time)) {
      revert();
      this.rescheduleError.set(
        `La cita excede el horario de cierre (16:00). Reduce su duración o elige una hora más temprana.`,
      );
      return;
    }

    const hasConflict = previous
      ? this.state.hasAppointmentConflict({
          therapistId: previous.therapistId,
          date,
          time,
          durationMinutes: effectiveDuration,
          excludeAppointmentId: appointmentId,
        })
      : false;

    const concurrentBeds = countConcurrentClinicAppointments(this.state.appointments(), {
      date,
      time,
      durationMinutes: effectiveDuration,
      excludeAppointmentId: appointmentId,
    });
    const bedLimitExceeded = concurrentBeds >= CLINIC_TOTAL_BEDS;

    this.reschedulingId.set(appointmentId);
    try {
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
        return;
      }

      const undoSnapshot = previous
        ? {
            appointmentId,
            date: previous.date,
            time: previous.time,
            durationMinutes: previous.durationMinutes,
          }
        : null;

      const notes: string[] = [];
      if (hasConflict) notes.push('en paralelo con otra cita');
      if (bedLimitExceeded) {
        notes.push(`camillas al límite: ${concurrentBeds + 1}/${CLINIC_TOTAL_BEDS}`);
      }
      const suffix = notes.length > 0 ? ` (${notes.join(' · ')})` : '';
      this.showFeedback(`Cita reprogramada a las ${time}${suffix}.`, undoSnapshot);
    } catch {
      revert();
      this.rescheduleError.set(
        'Error de conexión al reprogramar la cita. Intenta nuevamente.',
      );
    } finally {
      this.reschedulingId.set(null);
    }
  }

  protected async undoLastReschedule(): Promise<void> {
    const move = this.lastUndoableMove();
    if (!move || this.undoingMove()) return;
    this.undoingMove.set(true);
    try {
      const result = await this.state.rescheduleAppointment(move.appointmentId, {
        date: move.date,
        time: move.time,
        durationMinutes: move.durationMinutes,
      });
      if (!result.ok) {
        this.rescheduleError.set(
          result.error ?? 'No se pudo deshacer la reprogramación.',
        );
        return;
      }
      this.lastUndoableMove.set(null);
      this.showFeedback(`Reprogramación revertida a las ${move.time}.`);
    } catch {
      this.rescheduleError.set('Error de conexión al revertir el horario.');
    } finally {
      this.undoingMove.set(false);
    }
  }

  protected showFeedback(
    message: string,
    undoMove: {
      appointmentId: string;
      date: string;
      time: string;
      durationMinutes?: number;
    } | null = null,
  ): void {
    this.feedbackMessage.set(message);
    this.lastUndoableMove.set(undoMove);
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(
      () => {
        this.feedbackMessage.set(null);
        this.lastUndoableMove.set(null);
        this.feedbackTimer = null;
      },
      undoMove ? 8000 : 5000,
    );
  }

  protected dismissFeedback(): void {
    this.feedbackMessage.set(null);
    this.lastUndoableMove.set(null);
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
  }

  ngOnDestroy(): void {
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    if (this.searchUrlTimer) {
      clearTimeout(this.searchUrlTimer);
      this.searchUrlTimer = null;
    }
  }

  private handleEventDidMount(arg: EventMountArg): void {
    const el = arg.el;
    const onFocusIn = () => this.expandOverlappingHarness(el);
    const onFocusOut = () => this.restoreOverlappingHarness(el);
    el.addEventListener('focusin', onFocusIn);
    el.addEventListener('focusout', onFocusOut);
    this.eventFocusCleanup.set(el, () => {
      el.removeEventListener('focusin', onFocusIn);
      el.removeEventListener('focusout', onFocusOut);
    });
  }

  private handleEventWillUnmount(arg: EventMountArg): void {
    this.eventFocusCleanup.get(arg.el)?.();
    this.eventFocusCleanup.delete(arg.el);
  }

  private expandOverlappingHarness(el: HTMLElement): void {
    const harness = el.closest('.fc-timegrid-event-harness') as HTMLElement | null;
    const container = harness?.parentElement;
    if (!harness || !container) return;

    const targetRect = harness.getBoundingClientRect();
    const overlapping = Array.from(container.children).filter(
      (child): child is HTMLElement =>
        child.classList.contains('fc-timegrid-event-harness') &&
        (() => {
          const r = child.getBoundingClientRect();
          return r.top < targetRect.bottom - 2 && r.bottom > targetRect.top + 2;
        })(),
    );

    if (overlapping.length < 2) return;

    for (const item of overlapping) {
      if (item.dataset['origLeft'] === undefined) {
        item.dataset['origLeft'] = item.style.left;
        item.dataset['origRight'] = item.style.right;
        item.dataset['origZ'] = item.style.zIndex;
      }
    }

    overlapping.sort(
      (a, b) =>
        parseFloat(a.dataset['origLeft'] || '0') -
        parseFloat(b.dataset['origLeft'] || '0'),
    );

    const restWidth = 20 / (overlapping.length - 1);
    let cursor = 0;

    for (const item of overlapping) {
      const width = item === harness ? 80 : restWidth;
      const leftPct = cursor;
      const rightPct = Math.max(0, 100 - (cursor + width));
      item.style.left = `${leftPct.toFixed(2)}%`;
      item.style.right = `${rightPct.toFixed(2)}%`;
      item.style.zIndex = item === harness ? '20' : (item.dataset['origZ'] || '1');
      cursor += width;
    }
  }

  private restoreOverlappingHarness(el: HTMLElement): void {
    const harness = el.closest('.fc-timegrid-event-harness') as HTMLElement | null;
    const container = harness?.parentElement;
    if (!container) return;

    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.dataset['origLeft'] !== undefined) {
        child.style.left = child.dataset['origLeft'];
        child.style.right = child.dataset['origRight'] ?? '';
        child.style.zIndex = child.dataset['origZ'] ?? '';
        delete child.dataset['origLeft'];
        delete child.dataset['origRight'];
        delete child.dataset['origZ'];
      }
    }
  }
}
