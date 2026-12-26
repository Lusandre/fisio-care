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
  lucideBan,
  lucideChevronLeft,
  lucideChevronRight,
  lucideReceipt,
  lucideRotateCcw,
  lucideSearch,
} from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import {
  Patient,
  PaymentMethodConfig,
  PaymentRecord,
  Therapist,
} from '../../../../models/clinic.models';

export type DateScopeFilter = 'today' | 'all';

@Component({
  selector: 'app-cashier-payments-table',
  imports: [
    DecimalPipe,
    NgIcon,
    BrnSelectImports,
    HlmSelectImports,
    HlmCardImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmTableImports,
  ],
  providers: [
    provideIcons({
      lucideBan,
      lucideSearch,
      lucideRotateCcw,
      lucideChevronLeft,
      lucideChevronRight,
      lucideReceipt,
    }),
  ],
  templateUrl: './cashier-payments-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierPaymentsTableComponent {
  readonly payments = input.required<PaymentRecord[]>();
  readonly patients = input.required<Patient[]>();
  readonly therapists = input.required<Therapist[]>();
  readonly paymentMethods = input.required<PaymentMethodConfig[]>();
  readonly todayIso = input.required<string>();
  readonly canVoid = input<boolean>(false);

  readonly voidPayment = output<PaymentRecord>();

  readonly searchQuery = signal('');
  readonly therapistFilter = signal<string>('all');
  readonly methodFilter = signal<string>('all');
  readonly dateScope = signal<DateScopeFilter>('today');
  readonly pageSize = signal<number>(10);

  readonly currentPage = linkedSignal<number>(() => {
    this.searchQuery();
    this.therapistFilter();
    this.methodFilter();
    this.dateScope();
    this.pageSize();
    return 1;
  });

  readonly patientNameMap = computed(() => {
    const map = new Map<string, { fullName: string; cedula: string }>();
    for (const p of this.patients()) {
      map.set(p.id, { fullName: p.fullName, cedula: p.cedula });
    }
    return map;
  });

  readonly therapistNameMap = computed(() => {
    const map = new Map<string, string>();
    for (const t of this.therapists()) {
      map.set(t.id, t.fullName);
    }
    return map;
  });

  readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.therapistFilter() !== 'all' ||
      this.methodFilter() !== 'all' ||
      this.dateScope() !== 'today',
  );

  readonly filteredPayments = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const tFilter = this.therapistFilter();
    const mFilter = this.methodFilter();
    const scope = this.dateScope();
    const today = this.todayIso();
    const pMap = this.patientNameMap();
    const thMap = this.therapistNameMap();

    return this.payments().filter((pay) => {
      if (scope === 'today' && pay.date !== today) return false;
      if (tFilter !== 'all' && pay.therapistId !== tFilter) return false;

      if (mFilter !== 'all') {
        const matchesSplit = (pay.paymentSplits ?? []).some(
          (sp) => sp.methodName === mFilter,
        );
        if (!matchesSplit && !pay.methodName.includes(mFilter)) return false;
      }

      if (q) {
        const pt = pMap.get(pay.patientId);
        const th = pay.therapistId ? (thMap.get(pay.therapistId) ?? '') : '';
        const refs = (pay.paymentSplits ?? [])
          .map((sp) => sp.reference ?? '')
          .join(' ');
        const haystack = [
          pt?.fullName ?? '',
          pt?.cedula ?? '',
          th,
          pay.concept,
          pay.methodName,
          pay.reference ?? '',
          refs,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  });

  readonly totalItems = computed(() => this.filteredPayments().length);
  readonly activeFilteredCount = computed(
    () => this.filteredPayments().filter((p) => p.status !== 'voided').length,
  );
  readonly voidedFilteredCount = computed(
    () => this.filteredPayments().filter((p) => p.status === 'voided').length,
  );
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalItems() / this.pageSize())),
  );
  readonly safeCurrentPage = computed(() =>
    Math.min(this.currentPage(), this.totalPages()),
  );

  readonly paginatedPayments = computed(() => {
    const size = this.pageSize();
    const start = (this.safeCurrentPage() - 1) * size;
    return this.filteredPayments().slice(start, start + size);
  });

  readonly pageRangeLabel = computed(() => {
    const total = this.totalItems();
    if (total === 0) return '0 movimientos';
    const size = this.pageSize();
    const start = (this.safeCurrentPage() - 1) * size + 1;
    const end = Math.min(start + size - 1, total);
    return `Mostrando ${start}–${end} de ${total}`;
  });

  readonly therapistItemToString = (id: string): string => {
    if (id === 'all') return 'Todos los fisios';
    return this.therapistNameMap().get(id) ?? 'Fisioterapeuta';
  };

  readonly methodItemToString = (val: string): string =>
    val === 'all' ? 'Todos los métodos' : val;

  readonly dateScopeItemToString = (val: DateScopeFilter): string =>
    val === 'today' ? 'Solo hoy' : 'Todo el historial';

  readonly pageSizeItemToString = (val: number): string => `${val} por página`;

  getPatientName(patientId: string): string {
    return this.patientNameMap().get(patientId)?.fullName ?? 'Paciente';
  }

  getPatientCedula(patientId: string): string {
    return this.patientNameMap().get(patientId)?.cedula ?? '';
  }

  getTherapistName(therapistId?: string | null): string {
    if (!therapistId) return 'Sin asignar';
    return this.therapistNameMap().get(therapistId) ?? 'Fisioterapeuta';
  }

  formatEsDate(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  onTherapistChange(val: string | null | undefined): void {
    if (val) this.therapistFilter.set(val);
  }

  onMethodChange(val: string | null | undefined): void {
    if (val) this.methodFilter.set(val);
  }

  onDateScopeChange(val: DateScopeFilter | null | undefined): void {
    if (val) this.dateScope.set(val);
  }

  onPageSizeChange(val: number | null | undefined): void {
    if (val) this.pageSize.set(val);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.therapistFilter.set('all');
    this.methodFilter.set('all');
    this.dateScope.set('today');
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
