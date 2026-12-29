import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBan,
  lucideCalendar,
  lucideCalendarPlus,
  lucideCheck,
  lucideCheckCircle2,
  lucideChevronDown,
  lucideChevronUp,
  lucideClock,
  lucideCopy,
  lucideEye,
  lucideMessageCircle,
  lucidePencil,
  lucidePlay,
  lucideSlidersHorizontal,
  lucideStethoscope,
  lucideUser,
  lucideUserRound,
  lucideUserX,
  lucideWallet,
  lucideX,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports, HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { HlmSpinner } from '@spartan-ng/helm/spinner';
import { StatusBadgeComponent } from '../../../../components/status-badge/status-badge.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { Appointment, AppointmentStatus } from '../../../../models/clinic.models';
import { SystemMessageTemplateKey } from '../../../../models/message-template.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { MessageTemplateService } from '../../../../services/message-template.service';
import {
  MessagePreviewDialogComponent,
  MessagePreviewDialogContext,
} from '../../../../shared/components/message-preview-dialog/message-preview-dialog.component';
import {
  ALL_APPOINTMENT_STATUSES,
  DEFAULT_APPOINTMENT_DURATION_MINUTES,
  addMinutesToTime,
  getTherapistColor,
} from '../agenda-models';

export interface AppointmentDetailDialogContext {
  appointmentId: string;
}

export type AppointmentDetailDialogResult =
  | { action: 'edit'; appointment: Appointment }
  | { action: 'scheduleFollowUp'; appointment: Appointment }
  | { action: 'startSession'; appointmentId: string }
  | { action: 'viewPatient'; patientId: string }
  | { action: 'openCashier'; patientId: string }
  | { action: 'close' };

@Component({
  selector: 'app-appointment-detail-dialog',
  imports: [
    HlmDialogImports,
    HlmBadgeImports,
    HlmButton,
    HlmSelectImports,
    HlmSeparator,
    HlmSpinner,
    StatusBadgeComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideCalendar,
      lucideCalendarPlus,
      lucideCheck,
      lucideClock,
      lucideCopy,
      lucideUser,
      lucideUserRound,
      lucideStethoscope,
      lucidePencil,
      lucideEye,
      lucideMessageCircle,
      lucideChevronDown,
      lucideChevronUp,
      lucideWallet,
      lucidePlay,
      lucideCheckCircle2,
      lucideSlidersHorizontal,
      lucideUserX,
      lucideBan,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full min-w-0',
  },
  templateUrl: './appointment-detail-dialog.component.html',
})
export class AppointmentDetailDialogComponent {
  protected readonly state = inject(ClinicStateService);
  protected readonly messageTemplates = inject(MessageTemplateService);
  private readonly auth = inject(AuthService);
  private readonly dialogService = inject(HlmDialogService);
  private readonly dialogRef = inject<BrnDialogRef<AppointmentDetailDialogResult>>(BrnDialogRef);
  private readonly ctx = injectBrnDialogContext<AppointmentDetailDialogContext>();
  private readonly destroyRef = inject(DestroyRef);

  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyResetTimer) {
        clearTimeout(this.copyResetTimer);
      }
    });
  }

  protected readonly canEditSchedule = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion';
  });

  protected readonly canStartSession = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'fisioterapeuta' || role === 'pasante';
  });

  protected readonly canAccessCashier = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion';
  });

  protected readonly allStatuses = ALL_APPOINTMENT_STATUSES;
  protected readonly pendingCriticalAction = signal<AppointmentStatus | null>(null);
  protected readonly isDestructiveCriticalAction = computed(() => {
    const action = this.pendingCriticalAction();
    return action === 'Cancelada' || action === 'No asistió' || action === 'Completada';
  });
  protected readonly exceptionsExpanded = signal(false);
  protected readonly extrasExpanded = signal(false);
  protected readonly copiedField = signal<'cedula' | 'phone' | null>(null);
  protected readonly copyAnnouncement = signal<string>('');
  protected readonly statusFeedback = signal<string | null>(null);
  protected readonly selectedTemplateId = signal<string | null>(null);
  protected readonly whatsAppExpanded = signal(false);
  protected readonly statusError = signal<string | null>(null);
  protected readonly updatingStatus = signal(false);
  protected readonly updatingTargetStatus = signal<AppointmentStatus | null>(null);

  protected readonly appointment = computed(
    () => this.state.appointments().find((a) => a.id === this.ctx.appointmentId) ?? null,
  );

  protected readonly patient = computed(() => {
    const apt = this.appointment();
    return apt ? (this.state.getPatientById(apt.patientId) ?? null) : null;
  });

  protected readonly patientSubtitle = computed(() => {
    const pat = this.patient();
    return [pat?.cedula?.trim(), pat?.phone?.trim()].filter(Boolean).join(' · ');
  });

  protected readonly appointmentTypeMeta = computed(() => {
    const apt = this.appointment();
    return [apt?.type?.trim(), apt?.therapyType?.trim()].filter(Boolean).join(' · ');
  });

  protected readonly therapist = computed(() => {
    const apt = this.appointment();
    return apt ? (this.state.getTherapistById(apt.therapistId) ?? null) : null;
  });

  protected readonly therapistDot = computed(() => {
    const apt = this.appointment();
    if (!apt) return '#0F766E';
    return getTherapistColor(apt.therapistId, this.state.therapists()).dot;
  });

  protected readonly timeRange = computed(() => {
    const apt = this.appointment();
    if (!apt) return '';
    const end = addMinutesToTime(
      apt.time,
      apt.durationMinutes ?? DEFAULT_APPOINTMENT_DURATION_MINUTES,
    );
    return `${apt.time} – ${end}`;
  });

  protected readonly formattedDate = computed(() => {
    const iso = this.appointment()?.date ?? '';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return iso;
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
    return `${weekdays[dt.getDay()]} ${match[3]}/${match[2]}/${match[1]}`;
  });

  protected readonly patientBalance = computed(() =>
    this.state.getPatientBalance(this.appointment()?.patientId),
  );

  protected readonly pendingOrPositiveExtras = computed(() =>
    this.patientBalance().extras.filter((ex) => ex.balance !== 0),
  );

  protected readonly visibleExtras = computed(() => {
    const all = this.pendingOrPositiveExtras();
    return this.extrasExpanded() ? all : all.slice(0, 2);
  });

  protected readonly hiddenExtrasCount = computed(() =>
    Math.max(0, this.pendingOrPositiveExtras().length - this.visibleExtras().length),
  );

  protected readonly hasPendingDebt = computed(() => {
    const bal = this.patientBalance();
    return bal.sessionsBalance < 0 || bal.extras.some((ex) => ex.balance < 0);
  });

  protected readonly isTerminalStatus = computed(() => {
    const status = this.appointment()?.status;
    return status === 'Completada' || status === 'Cancelada' || status === 'No asistió';
  });

  protected readonly hasPrimaryActionBlock = computed(() => {
    const status = this.appointment()?.status;
    if (!status) return false;
    if (status === 'Pendiente') return this.canEditSchedule() || this.canStartSession();
    if (status === 'Confirmada') return this.canStartSession();
    if (status === 'En sala') return this.canStartSession();
    return true;
  });

  protected readonly secondaryActionsGridClass = computed(() => {
    const count =
      1 + (this.canAccessCashier() ? 1 : 0) + (this.canEditSchedule() ? 1 : 0);
    if (count === 3) return 'grid grid-cols-2 gap-2 sm:grid-cols-3';
    if (count === 2) return 'grid grid-cols-2 gap-2';
    return 'grid grid-cols-1 gap-2';
  });

  protected readonly thirdActionColSpanClass = computed(() => {
    const count =
      1 + (this.canAccessCashier() ? 1 : 0) + (this.canEditSchedule() ? 1 : 0);
    return count === 3 ? 'col-span-2 sm:col-span-1' : '';
  });

  protected readonly availableTemplates = this.messageTemplates.activeTemplates;

  protected readonly templateItemToString = (id: string): string =>
    this.availableTemplates().find((tpl) => tpl.id === id)?.name ?? 'Plantilla de mensaje';

  protected readonly suggestedTemplateKey = computed<SystemMessageTemplateKey>(() => {
    const status = this.appointment()?.status;
    switch (status) {
      case 'Pendiente':
        return 'appointment_confirmation';
      case 'Confirmada':
      case 'En sala':
        return 'appointment_reminder';
      case 'Completada':
        return 'whatsapp_general';
      case 'Cancelada':
      case 'No asistió':
        return 'appointment_reschedule';
      default:
        return 'appointment_reminder';
    }
  });

  protected readonly orderedTemplates = computed(() => {
    const templates = this.availableTemplates();
    const preferredKey = this.suggestedTemplateKey();
    const preferred = templates.find((tpl) => tpl.templateKey === preferredKey);
    if (!preferred) return templates;
    return [preferred, ...templates.filter((tpl) => tpl.id !== preferred.id)];
  });

  protected readonly effectiveTemplate = computed(() => {
    const templates = this.orderedTemplates();
    if (!templates.length) return null;

    const chosenId = this.selectedTemplateId();
    if (chosenId) {
      const match = templates.find((tpl) => tpl.id === chosenId);
      if (match) return match;
    }

    return templates[0];
  });

  protected readonly isUsingSuggestedTemplate = computed(() => {
    const active = this.effectiveTemplate();
    return Boolean(active && active.templateKey === this.suggestedTemplateKey());
  });

  protected readonly renderedWhatsAppMessage = computed(() => {
    const apt = this.appointment();
    const pat = this.patient();
    const th = this.therapist();
    if (!apt || !pat) return '';

    const tpl = this.effectiveTemplate();
    const fallbackBody =
      'Hola {{paciente}}, te recordamos tu cita de {{terapia}} en {{clinica}} para el {{fecha}} a las {{hora}} con {{terapeuta}}. ¡Te esperamos!';

    return this.messageTemplates.renderMessage(tpl?.body ?? fallbackBody, {
      paciente: pat.fullName,
      fecha: this.messageTemplates.formatIsoDateToDisplay(apt.date),
      hora: apt.time,
      terapeuta: th?.fullName ?? 'nuestro equipo',
      terapia: apt.therapyType,
      clinica: 'Somos Fisio',
    });
  });

  protected readonly whatsAppUrl = computed(() => {
    const pat = this.patient();
    const msg = this.renderedWhatsAppMessage();
    if (!pat || !msg) return null;
    return this.state.buildWhatsAppUrl(pat.phone, msg);
  });

  protected copyField(field: 'cedula' | 'phone', value: string | undefined): void {
    const clean = value?.trim();
    if (!clean || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(clean)
      .then(() => {
        this.copiedField.set(field);
        this.copyAnnouncement.set(
          field === 'cedula'
            ? 'Cédula copiada al portapapeles.'
            : 'Teléfono copiado al portapapeles.',
        );
        if (this.copyResetTimer) {
          clearTimeout(this.copyResetTimer);
        }
        this.copyResetTimer = setTimeout(() => {
          this.copiedField.set(null);
        }, 1500);
      })
      .catch(() => {
        this.copyAnnouncement.set('No se pudo copiar al portapapeles.');
      });
  }

  protected onTemplateSelect(value: string | string[] | null | undefined): void {
    const id = Array.isArray(value) ? value[0] : value;
    if (id) {
      this.selectedTemplateId.set(id);
    }
  }

  protected openMessagePreview(): void {
    const pat = this.patient();
    const msg = this.renderedWhatsAppMessage();
    if (!pat || !msg) return;

    const context: MessagePreviewDialogContext = {
      templateName: this.effectiveTemplate()?.name ?? 'Mensaje WhatsApp',
      recipientLabel: pat.fullName,
      recipientSublabel: pat.phone,
      message: msg,
      whatsAppUrl: this.whatsAppUrl(),
      isSample: false,
    };

    this.dialogService.open(MessagePreviewDialogComponent, {
      context,
      contentClass:
        'w-[calc(100vw-1.5rem)] max-w-[460px] max-h-[90dvh] overflow-y-auto p-4 sm:p-6',
    });
  }

  protected toggleExceptions(): void {
    this.exceptionsExpanded.update((open) => !open);
  }

  protected onManualStatusSelect(
    value: AppointmentStatus | AppointmentStatus[] | null | undefined,
  ): void {
    const status = Array.isArray(value) ? value[0] : value;
    const currentStatus = this.appointment()?.status;
    if (!status || status === currentStatus) return;
    this.statusError.set(null);
    // Exigir confirmación en Cancelada, No asistió, Completada manual o reactivación desde estado terminal
    if (
      status === 'Cancelada' ||
      status === 'No asistió' ||
      status === 'Completada' ||
      this.isTerminalStatus()
    ) {
      this.pendingCriticalAction.set(status);
      return;
    }
    this.pendingCriticalAction.set(null);
    void this.applyStatus(status);
  }

  protected confirmCriticalAction(): void {
    const action = this.pendingCriticalAction();
    if (!action || this.updatingStatus()) return;
    void this.applyStatus(action);
  }

  protected async applyStatus(status: AppointmentStatus): Promise<void> {
    if (this.updatingStatus()) return;
    const apt = this.appointment();
    if (!apt) return;

    this.updatingStatus.set(true);
    this.updatingTargetStatus.set(status);
    this.statusError.set(null);
    this.statusFeedback.set(null);

    try {
      const isActivating =
        status === 'Pendiente' || status === 'Confirmada' || status === 'En sala';
      const pat = this.patient();
      if (isActivating && pat?.careStatus === 'discharged' && this.state.readmitPatient) {
        const readmitRes = await this.state.readmitPatient({
          patientId: pat.id,
          reason: apt.notes?.trim() || 'Nuevo ingreso',
        });
        if (!readmitRes.ok) {
          this.statusError.set(
            readmitRes.error ?? 'No se pudo reactivar al paciente antes de activar la cita.',
          );
          return;
        }
      }

      const result = await this.state.updateAppointmentStatus(apt.id, status);
      if (!result.ok) {
        this.statusError.set(
          result.error ?? 'No se pudo actualizar el estado de la cita.',
        );
        return;
      }
      this.pendingCriticalAction.set(null);
      this.selectedTemplateId.set(null);
      this.statusFeedback.set(
        isActivating && pat?.careStatus === 'discharged'
          ? `Paciente reactivado y estado actualizado a ${status}.`
          : `Estado actualizado a ${status}.`,
      );
    } catch {
      this.statusError.set(
        'Error de conexión al actualizar el estado. Verifica tu Wi-Fi e intenta nuevamente.',
      );
    } finally {
      this.updatingStatus.set(false);
      this.updatingTargetStatus.set(null);
    }
  }

  protected closeDialog(): void {
    this.dialogRef.close({ action: 'close' });
  }

  protected editAppointment(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'edit', appointment: apt });
  }

  protected scheduleFollowUp(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'scheduleFollowUp', appointment: apt });
  }

  protected startSession(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'startSession', appointmentId: apt.id });
  }

  protected viewPatient(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'viewPatient', patientId: apt.patientId });
  }

  protected openCashier(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'openCashier', patientId: apt.patientId });
  }

  protected toggleWhatsAppOptions(): void {
    this.whatsAppExpanded.update((open) => !open);
  }
}
