import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AppointmentStatus } from '../../models/clinic.models';

const STATUS_STYLE_MAP: Record<AppointmentStatus, string> = {
  Pendiente: 'bg-amber-50 text-amber-800 border-amber-200',
  Confirmada: 'bg-sky-50 text-sky-800 border-sky-200',
  'En sala': 'bg-teal-50 text-teal-800 border-teal-200',
  Completada: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelada: 'bg-slate-100 text-slate-600 border-slate-200',
  'No asistió': 'bg-rose-50 text-rose-800 border-rose-200',
};

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './status-badge.component.html',
})
export class StatusBadgeComponent {
  readonly status = input.required<AppointmentStatus>();

  protected readonly badgeClasses = computed(
    () => STATUS_STYLE_MAP[this.status()] ?? 'bg-slate-100 text-slate-700 border-slate-200',
  );
}
