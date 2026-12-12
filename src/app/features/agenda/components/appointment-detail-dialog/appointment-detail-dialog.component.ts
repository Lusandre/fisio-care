import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBan,
  lucideCalendar,
  lucideCheckCircle2,
  lucideClock,
  lucideEye,
  lucideMessageCircle,
  lucidePencil,
  lucidePlay,
  lucideStethoscope,
  lucideUser,
  lucideUserX,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports, HlmDialogService } from '@spartan-ng/helm/dialog';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSeparator } from '@spartan-ng/helm/separator';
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
  addMinutesToTime,
  getTherapistColor,
} from '../agenda-models';

export interface AppointmentDetailDialogContext {
  appointmentId: string;
}

export type AppointmentDetailDialogResult =
  | { action: 'edit'; appointment: Appointment }
  | { action: 'startSession'; appointmentId: string }
  | { action: 'close' };

@Component({
  selector: 'app-appointment-detail-dialog',
  imports: [
    HlmDialogImports,
    HlmBadgeImports,
    HlmButton,
    HlmSelectImports,
    HlmSeparator,
    StatusBadgeComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucideCalendar,
      lucideClock,
      lucideUser,
      lucideStethoscope,
      lucidePencil,
      lucideEye,
      lucideMessageCircle,
      lucidePlay,
      lucideCheckCircle2,
      lucideUserX,
      lucideBan,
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

  protected readonly canEditSchedule = computed(() => {
    const role = this.auth.role();
    return role === 'admin' || role === 'recepcion';
  });

  protected readonly allStatuses = ALL_APPOINTMENT_STATUSES;
  protected readonly pendingCriticalAction = signal<'Cancelada' | 'No asistió' | null>(null);
  protected readonly selectedTemplateId = signal<string | null>(null);

  protected readonly appointment = computed(
    () => this.state.appointments().find((a) => a.id === this.ctx.appointmentId) ?? null,
  );

  protected readonly patient = computed(() => {
    const apt = this.appointment();
    return apt ? (this.state.getPatientById(apt.patientId) ?? null) : null;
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
    const end = addMinutesToTime(apt.time, apt.durationMinutes ?? 60);
    return `${apt.time} – ${end}`;
  });

  protected readonly isTerminalStatus = computed(() => {
    const status = this.appointment()?.status;
    return status === 'Completada' || status === 'Cancelada' || status === 'No asistió';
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

  protected onManualStatusSelect(
    value: AppointmentStatus | AppointmentStatus[] | null | undefined,
  ): void {
    const status = Array.isArray(value) ? value[0] : value;
    if (!status) return;
    if (status === 'Cancelada' || status === 'No asistió') {
      this.pendingCriticalAction.set(status);
      return;
    }
    this.pendingCriticalAction.set(null);
    this.applyStatus(status);
  }

  protected confirmCriticalAction(): void {
    const action = this.pendingCriticalAction();
    if (!action) return;
    this.pendingCriticalAction.set(null);
    this.applyStatus(action);
  }

  protected applyStatus(status: AppointmentStatus): void {
    const apt = this.appointment();
    if (!apt) return;
    this.pendingCriticalAction.set(null);
    this.selectedTemplateId.set(null);
    this.state.updateAppointmentStatus(apt.id, status);
  }

  protected editAppointment(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'edit', appointment: apt });
  }

  protected startSession(): void {
    const apt = this.appointment();
    if (!apt) return;
    this.dialogRef.close({ action: 'startSession', appointmentId: apt.id });
  }
}
