import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucideSearch, lucideX } from '@ng-icons/lucide';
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
  imports: [NgIcon, HlmCardImports, HlmInput, HlmButton],
  providers: [provideIcons({ lucideSearch, lucideChevronRight, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  templateUrl: './patient-list.component.html',
})
export class PatientListComponent {
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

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

  protected onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQueryChange.emit(value);
  }

  protected clearSearch(): void {
    this.searchQueryChange.emit('');
    this.searchInput()?.nativeElement.focus();
  }

  protected clearFilters(): void {
    this.searchQueryChange.emit('');
    this.quickFilterChange.emit('all');
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
      return;
    }
    const el = this.searchInput()?.nativeElement;
    if (!el || el.offsetParent === null) return;
    event.preventDefault();
    el.focus();
    el.select();
  }
}
