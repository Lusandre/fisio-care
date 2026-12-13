import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideSearch, lucideX } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { Patient } from '../../../../models/clinic.models';

export type PatientQuickFilter = 'all' | 'pending' | 'no_history' | 'quick_profile';

export interface PatientListBadge {
  label: string;
  className: string;
}

export interface PatientListItem {
  patient: Patient;
  badge: PatientListBadge | null;
}

export interface PatientFilterCounts {
  all: number;
  pending: number;
  noHistory: number;
  quickProfile: number;
}

@Component({
  selector: 'app-patient-list',
  imports: [FormsModule, NgIcon, HlmCardImports, HlmInput, HlmBadgeImports, HlmButton],
  providers: [provideIcons({ lucideSearch, lucideChevronRight, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-list.component.html',
})
export class PatientListComponent {
  readonly items = input.required<PatientListItem[]>();
  readonly selectedPatientId = input<string | null>(null);
  readonly searchQuery = input<string>('');
  readonly quickFilter = input<PatientQuickFilter>('all');
  readonly counts = input.required<PatientFilterCounts>();

  readonly searchQueryChange = output<string>();
  readonly quickFilterChange = output<PatientQuickFilter>();
  readonly selectPatient = output<string>();

  protected readonly filterOptions: {
    id: PatientQuickFilter;
    label: string;
    countKey: keyof PatientFilterCounts;
  }[] = [
    { id: 'all', label: 'Todos', countKey: 'all' },
    { id: 'pending', label: 'Saldo pend.', countKey: 'pending' },
    { id: 'no_history', label: 'Sin historia', countKey: 'noHistory' },
    { id: 'quick_profile', label: 'Ficha rápida', countKey: 'quickProfile' },
  ];

  protected clearFilters(): void {
    this.searchQueryChange.emit('');
    this.quickFilterChange.emit('all');
  }
}
