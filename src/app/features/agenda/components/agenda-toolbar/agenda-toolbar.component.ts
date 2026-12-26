import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronLeft,
  lucideChevronRight,
  lucidePlus,
  lucideSearch,
  lucideSlidersHorizontal,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmLabel } from '@spartan-ng/helm/label';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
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
  imports: [HlmButton, HlmInput, HlmLabel, HlmPopoverImports, HlmSelectImports, NgIcon],
  providers: [
    provideIcons({
      lucideChevronLeft,
      lucideChevronRight,
      lucidePlus,
      lucideSearch,
      lucideSlidersHorizontal,
      lucideX,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agenda-toolbar.component.html',
})
export class AgendaToolbarComponent {
  readonly title = input.required<string>();
  readonly currentView = input.required<CalendarViewType>();
  readonly selectedTherapistId = input.required<string>();
  readonly therapists = input.required<readonly Therapist[]>();
  readonly selectedStatusFilter = input<AppointmentStatus | null>(null);
  readonly searchQuery = input<string>('');
  readonly statusCounts = input.required<AgendaStatusCounts>();
  readonly activeBedsCount = input<number>(0);
  readonly totalBeds = input<number>(6);
  readonly readOnly = input<boolean>(false);

  readonly goToday = output<void>();
  readonly goPrev = output<void>();
  readonly goNext = output<void>();
  readonly viewChange = output<CalendarViewType>();
  readonly therapistChange = output<string>();
  readonly statusFilterChange = output<AppointmentStatus | null>();
  readonly searchQueryChange = output<string>();
  readonly clearFilters = output<void>();
  readonly newAppointment = output<void>();

  protected readonly viewOptions = CALENDAR_VIEW_OPTIONS;

  protected readonly activePopoverFilterCount = computed(() => {
    let count = 0;
    if (!this.readOnly() && this.selectedTherapistId() !== 'all') count++;
    if (this.selectedStatusFilter() !== null) count++;
    return count;
  });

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

  protected readonly statusSelectValue = computed<string>(
    () => this.selectedStatusFilter() ?? 'all',
  );

  protected readonly statusOptions = computed<
    readonly { value: string; label: string; count: number }[]
  >(() => {
    const c = this.statusCounts();
    return [
      { value: 'all', label: 'Todos los estados', count: c.total },
      { value: 'Pendiente', label: 'Pendiente', count: c.pending },
      { value: 'Confirmada', label: 'Confirmada', count: c.confirmed },
      { value: 'En sala', label: 'En sala', count: c.inRoom },
      { value: 'Completada', label: 'Completada', count: c.completed },
      { value: 'No asistió', label: 'No asistió', count: c.noShow },
      { value: 'Cancelada', label: 'Cancelada', count: c.canceled },
    ];
  });

  protected readonly statusItemToString = (val: string): string => {
    const found = this.statusOptions().find((o) => o.value === val);
    return found ? `${found.label} (${found.count})` : 'Todos los estados';
  };

  protected onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQueryChange.emit(val);
  }

  protected clearSearch(): void {
    this.searchQueryChange.emit('');
  }

  protected onSelectTherapist(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? (value[0] ?? 'all') : (value ?? 'all');
    this.therapistChange.emit(resolved);
  }

  protected onSelectStatus(value: string | string[] | null | undefined): void {
    const resolved = Array.isArray(value) ? (value[0] ?? 'all') : (value ?? 'all');
    if (resolved === 'all') {
      this.statusFilterChange.emit(null);
      return;
    }
    this.statusFilterChange.emit(resolved as AppointmentStatus);
  }
}
