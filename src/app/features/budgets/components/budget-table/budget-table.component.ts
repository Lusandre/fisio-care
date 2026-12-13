import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronLeft,
  lucideChevronRight,
  lucideCopy,
  lucideEye,
  lucideFileText,
  lucidePlus,
  lucideRotateCcw,
  lucideSearch,
  lucideTrash2,
} from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSkeleton } from '@spartan-ng/helm/skeleton';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { BudgetDocument } from '../../../../models/budget.models';

export type BudgetValidityFilter = 'all' | 'active' | 'expired';
export type BudgetHistoryFilter = 'all' | 'linked' | 'unlinked';

@Component({
  selector: 'app-budget-table',
  imports: [
    DecimalPipe,
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmSkeleton,
    HlmTableImports,
  ],
  providers: [
    provideIcons({
      lucideSearch,
      lucidePlus,
      lucideEye,
      lucideCopy,
      lucideTrash2,
      lucideChevronLeft,
      lucideChevronRight,
      lucideRotateCcw,
      lucideFileText,
    }),
  ],
  templateUrl: './budget-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetTableComponent {
  readonly budgets = input.required<BudgetDocument[]>();
  readonly todayIso = input.required<string>();
  readonly isAdmin = input<boolean>(false);
  readonly loading = input<boolean>(false);

  readonly createNew = output<void>();
  readonly viewBudget = output<BudgetDocument>();
  readonly copyBudget = output<BudgetDocument>();
  readonly deleteBudget = output<string>();

  readonly searchQuery = signal('');
  readonly validityFilter = signal<BudgetValidityFilter>('all');
  readonly historyFilter = signal<BudgetHistoryFilter>('all');
  readonly pageSize = signal<number>(10);

  // Resetea automáticamente a la página 1 cuando cambian filtros o tamaño de página
  readonly currentPage = linkedSignal<number>(() => {
    this.searchQuery();
    this.validityFilter();
    this.historyFilter();
    this.pageSize();
    return 1;
  });

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.validityFilter() !== 'all' ||
      this.historyFilter() !== 'all',
  );

  readonly filteredBudgets = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const validity = this.validityFilter();
    const histFilter = this.historyFilter();
    const today = this.todayIso();

    return this.budgets().filter((item) => {
      if (q) {
        const haystack = [
          item.budgetCode,
          item.patientName,
          item.patientDocument,
          item.medicalDiagnosis,
          item.historyNumber ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (histFilter === 'linked' && !item.historyNumber) return false;
      if (histFilter === 'unlinked' && Boolean(item.historyNumber)) return false;

      if (validity !== 'all') {
        const expired = this.isExpired(item, today);
        if (validity === 'active' && expired) return false;
        if (validity === 'expired' && !expired) return false;
      }

      return true;
    });
  });

  readonly totalItems = computed(() => this.filteredBudgets().length);

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalItems() / this.pageSize())),
  );

  readonly safeCurrentPage = computed(() =>
    Math.min(this.currentPage(), this.totalPages()),
  );

  readonly paginatedBudgets = computed(() => {
    const size = this.pageSize();
    const start = (this.safeCurrentPage() - 1) * size;
    return this.filteredBudgets().slice(start, start + size);
  });

  readonly pageRangeLabel = computed(() => {
    const total = this.totalItems();
    if (total === 0) return '0 resultados';
    const size = this.pageSize();
    const start = (this.safeCurrentPage() - 1) * size + 1;
    const end = Math.min(start + size - 1, total);
    return `Mostrando ${start}–${end} de ${total}`;
  });

  readonly validityItemToString = (val: BudgetValidityFilter): string => {
    if (val === 'active') return 'Solo vigentes';
    if (val === 'expired') return 'Solo vencidos';
    return 'Todas las vigencias';
  };

  readonly historyItemToString = (val: BudgetHistoryFilter): string => {
    if (val === 'linked') return 'Con historia inicial';
    if (val === 'unlinked') return 'Sin historia vinculada';
    return 'Todas las historias';
  };

  readonly pageSizeItemToString = (val: number): string => `${val} por página`;

  isExpired(item: BudgetDocument, todayIso: string): boolean {
    const issuedMs = Date.parse(item.issuedDate);
    const todayMs = Date.parse(todayIso);
    if (!Number.isFinite(issuedMs) || !Number.isFinite(todayMs)) return false;
    const expiresMs = issuedMs + item.validityDays * 86400000;
    return todayMs > expiresMs;
  }

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  onValidityChange(val: BudgetValidityFilter | null | undefined): void {
    if (val) this.validityFilter.set(val);
  }

  onHistoryChange(val: BudgetHistoryFilter | null | undefined): void {
    if (val) this.historyFilter.set(val);
  }

  onPageSizeChange(val: number | null | undefined): void {
    if (val) this.pageSize.set(val);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.validityFilter.set('all');
    this.historyFilter.set('all');
  }

  prevPage(): void {
    if (this.safeCurrentPage() > 1) {
      this.currentPage.set(this.safeCurrentPage() - 1);
    }
  }

  nextPage(): void {
    if (this.safeCurrentPage() < this.totalPages()) {
      this.currentPage.set(this.safeCurrentPage() + 1);
    }
  }
}
