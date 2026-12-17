import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucidePlus, lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { AppointmentStatus, Therapist } from '../../../../models/clinic.models';
import {
  CALENDAR_VIEW_OPTIONS,
  CalendarViewType,
  getTherapistColor,
} from '../agenda-models';

export interface AgendaStatusCounts {
  total: number;
  pending: number;
  confirmed: number;
  inRoom: number;
  completed: number;
  noShow: number;
  canceled: number;
}

@Component({
  selector: 'app-agenda-toolbar',
  imports: [HlmButton, HlmSelectImports, NgIcon],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucidePlus, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda-toolbar.component.html',
})
export class AgendaToolbarComponent {
  readonly title = input.required<string>();
  readonly currentView = input.required<CalendarViewType>();
  readonly selectedTherapistId = input.required<string>();
  readonly therapists = input.required<readonly Therapist[]>();
  readonly selectedStatusFilter = input<AppointmentStatus | null>(null);
  readonly statusCounts = input.required<AgendaStatusCounts>();
  readonly readOnly = input<boolean>(false);

  readonly goToday = output<void>();
  readonly goPrev = output<void>();
  readonly goNext = output<void>();
  readonly viewChange = output<CalendarViewType>();
  readonly therapistChange = output<string>();
  readonly statusFilterChange = output<AppointmentStatus | null>();
  readonly newAppointment = output<void>();

  protected readonly viewOptions = CALENDAR_VIEW_OPTIONS;

  protected readonly formattedTitle = computed(() => {
    const raw = this.title().trim();
    if (!raw) return '';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  });

  protected readonly selectedTherapistColor = computed<string | null>(() => {
    const id = this.selectedTherapistId();
    if (!id || id === 'all') return null;
    return getTherapistColor(id, this.therapists()).dot;
  });

  protected readonly therapistItemToString = (id: string): string => {
    if (id === 'all') return 'Todos los fisios';
    return this.therapists().find((t) => t.id === id)?.fullName ?? 'Todos los fisios';
  };

  protected therapistColor(id: string): string {
    return getTherapistColor(id, this.therapists()).dot;
  }

  protected onSelectTherapist(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? (value[0] ?? 'all') : (value ?? 'all');
    this.therapistChange.emit(resolved);
  }
}
