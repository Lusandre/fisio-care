import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDownload, lucidePrinter, lucideX } from '@ng-icons/lucide';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { DateInputEsComponent } from '../../../../shared/components/date-input-es/date-input-es.component';

interface MethodClosingRow {
  methodName: string;
  currency: 'USD' | 'Bs';
  count: number;
  totalUsd: number;
  totalBs: number;
}

@Component({
  selector: 'app-cashier-closing-dialog',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    NgIcon,
    HlmDialogImports,
    HlmButton,
    HlmBadgeImports,
    HlmTableImports,
    DateInputEsComponent,
  ],
  providers: [provideIcons({ lucidePrinter, lucideDownload, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cashier-closing-dialog.component.html',
})
export class CashierClosingDialogComponent {
  protected readonly state = inject(ClinicStateService);
  private readonly dialogRef = inject(BrnDialogRef);

  protected readonly dateControl = new FormControl(this.state.todayIso, {
    nonNullable: true,
  });
  protected readonly selectedDate = toSignal(this.dateControl.valueChanges, {
    initialValue: this.state.todayIso,
  });

  protected readonly dayPayments = computed(() => {
    const date = this.selectedDate() || this.state.todayIso;
    return this.state.payments().filter((p) => p.date === date);
  });

  protected readonly activeDayPayments = computed(() =>
    this.dayPayments().filter((p) => p.status !== 'voided'),
  );

  protected readonly voidedDayPayments = computed(() =>
    this.dayPayments().filter((p) => p.status === 'voided'),
  );

  protected readonly methodBreakdown = computed<MethodClosingRow[]>(() => {
    const map = new Map<string, MethodClosingRow>();

    const ensure = (methodName: string, currency: 'USD' | 'Bs'): MethodClosingRow => {
      const key = `${methodName}__${currency}`;
      let row = map.get(key);
      if (!row) {
        row = { methodName, currency, count: 0, totalUsd: 0, totalBs: 0 };
        map.set(key, row);
      }
      return row;
    };

    for (const m of this.state.paymentMethods) {
      ensure(m.name, m.currency);
    }

    for (const pay of this.activeDayPayments()) {
      if (pay.paymentSplits && pay.paymentSplits.length > 0) {
        for (const sp of pay.paymentSplits) {
          const row = ensure(sp.methodName, sp.currency);
          row.count += 1;
          row.totalUsd += sp.amountUsd;
          row.totalBs += sp.amountBs;
        }
      } else {
        const cur: 'USD' | 'Bs' = pay.currency === 'Bs' ? 'Bs' : 'USD';
        const row = ensure(pay.methodName, cur);
        row.count += 1;
        row.totalUsd += pay.amountUsd;
        row.totalBs += pay.amountBs;
      }
    }

    return Array.from(map.values()).filter((r) => r.count > 0);
  });

  protected readonly totalUsdCollected = computed(() =>
    this.methodBreakdown()
      .filter((r) => r.currency === 'USD')
      .reduce((sum, r) => sum + r.totalUsd, 0),
  );

  protected readonly totalBsCollected = computed(() =>
    this.methodBreakdown()
      .filter((r) => r.currency === 'Bs')
      .reduce((sum, r) => sum + r.totalBs, 0),
  );

  protected readonly totalRefUsd = computed(() =>
    this.activeDayPayments().reduce((sum, p) => sum + p.amountUsd, 0),
  );

  protected getPatientName(patientId: string): string {
    return this.state.getPatientById(patientId)?.fullName ?? 'Paciente';
  }

  protected getTherapistName(therapistId?: string | null): string {
    if (!therapistId) return 'Sin asignar';
    return this.state.getTherapistById(therapistId)?.fullName ?? 'Fisioterapeuta';
  }

  protected formatEsDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
  }

  protected printReport(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    document.body.classList.add('printing-clinical-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-clinical-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  }

  private escapeCsvCell(value: string): string {
    const raw = String(value ?? '');
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  protected exportCsv(): void {
    const date = this.selectedDate() || this.state.todayIso;
    const rows: string[][] = [
      ['CIERRE DE CAJA DIARIO', this.formatEsDate(date)],
      [],
      ['RESUMEN POR METODO DE PAGO'],
      ['Metodo', 'Moneda', 'Operaciones', 'Total USD', 'Total Bs'],
      ...this.methodBreakdown().map((r) => [
        r.methodName,
        r.currency,
        String(r.count),
        r.totalUsd.toFixed(2),
        r.totalBs.toFixed(2),
      ]),
      [],
      ['TOTAL COBRADO USD', '', '', this.totalUsdCollected().toFixed(2), ''],
      ['TOTAL COBRADO BS', '', '', '', this.totalBsCollected().toFixed(2)],
      ['REFERENCIA TOTAL EN USD', '', '', this.totalRefUsd().toFixed(2), ''],
      [],
      ['DETALLE DE MOVIMIENTOS'],
      [
        'Hora',
        'Paciente',
        'Fisioterapeuta',
        'Concepto',
        'Metodo',
        'Referencia',
        'Estado',
        'Tasa BCV',
        'Ref. USD',
        'Equiv. Bs',
        'Motivo Anulacion',
      ],
      ...this.dayPayments().map((p) => {
        const splitRefs = (p.paymentSplits ?? [])
          .map((sp) => sp.reference)
          .filter((r): r is string => Boolean(r))
          .join(' / ');
        return [
          p.time,
          this.getPatientName(p.patientId),
          this.getTherapistName(p.therapistId),
          p.concept,
          p.methodName,
          splitRefs || p.reference || '',
          p.status === 'voided' ? 'ANULADO' : 'ACTIVO',
          p.exchangeRate.toFixed(2),
          p.amountUsd.toFixed(2),
          p.amountBs.toFixed(2),
          p.voidReason ?? '',
        ];
      }),
    ];

    const csv =
      '\uFEFF' +
      rows
        .map((cols) => cols.map((c) => this.escapeCsvCell(c)).join(','))
        .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cierre-caja-${date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
