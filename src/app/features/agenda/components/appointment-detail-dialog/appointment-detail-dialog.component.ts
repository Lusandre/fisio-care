import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendar,
  lucideClock,
  lucideMessageCircle,
  lucidePencil,
  lucidePlay,
  lucideStethoscope,
  lucideUser,
} from '@ng-icons/lucide';
import { BrnDialogRef, injectBrnDialogContext } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSeparator } from '@spartan-ng/helm/separator';
import { StatusBadgeComponent } from '../../../../components/status-badge/status-badge.component';
import { Appointment, AppointmentStatus } from '../../../../models/clinic.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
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
      lucideMessageCircle,
      lucidePlay,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './appointment-detail-dialog.component.html',
})
export class AppointmentDetailDialogComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject<BrnDialogRef<AppointmentDetailDialogResult>>(BrnDialogRef);
  private readonly ctx = injectBrnDialogContext<AppointmentDetailDialogContext>();

  protected readonly allStatuses = ALL_APPOINTMENT_STATUSES;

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

  protected readonly whatsAppUrl = computed(() => {
    const apt = this.appointment();
    const pat = this.patient();
    const th = this.therapist();
    if (!apt || !pat) return null;
    const msg = `Hola ${pat.fullName}, te recordamos tu cita de fisioterapia en FisioCare para el ${apt.date} a las ${apt.time} con ${th?.fullName ?? 'nuestro equipo'}. ¡Te esperamos!`;
    return this.state.buildWhatsAppUrl(pat.phone, msg);
  });

  protected onStatusChange(status: AppointmentStatus): void {
    const apt = this.appointment();
    if (!apt) return;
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
