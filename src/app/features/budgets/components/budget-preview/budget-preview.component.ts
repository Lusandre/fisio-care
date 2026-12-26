import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  BudgetGender,
  BudgetItem,
  DEFAULT_BUDGET_SETTINGS,
  resolveBudgetImportantNote,
} from '../../../../models/budget.models';
import { formatSpanishDateLong } from '../../../../services/budget.service';

export interface BudgetPreviewData {
  city: string;
  issuedDate: string;
  bcvRate: number;
  patientName: string;
  patientDocument: string;
  patientGender: BudgetGender;
  patientAge: number;
  medicalDiagnosis: string;
  historyNumber: string | null;
  items: BudgetItem[];
  totalUsd: number;
  validityDays: number;
  paymentBeneficiary: string;
  zelleEmail: string;
  extraNote: string;
  therapistName: string;
  therapistTitle: string;
  therapistCredentials: string;
}

export interface BudgetPreviewRow {
  quantity: number;
  description: string;
  unitPriceUsd: number;
  subtotalUsd: number;
  subtotalBs: number;
}

@Component({
  selector: 'app-budget-preview',
  imports: [DecimalPipe],
  templateUrl: './budget-preview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetPreviewComponent {
  readonly data = input.required<BudgetPreviewData>();

  readonly formattedDate = computed(() =>
    formatSpanishDateLong(this.data().issuedDate),
  );

  readonly tableRows = computed<BudgetPreviewRow[]>(() => {
    const rate = Math.max(0, Number(this.data().bcvRate) || 0);
    return this.data().items.map((item) => {
      const quantity = Math.max(1, Math.floor(item.quantity));
      const unitPriceUsd = Math.max(0, Number(item.unitPriceUsd));
      const subtotalUsd = quantity * unitPriceUsd;
      return {
        quantity,
        description: item.description.trim() || 'Sesión de fisioterapia',
        unitPriceUsd,
        subtotalUsd,
        subtotalBs: subtotalUsd * rate,
      };
    });
  });

  readonly totalBs = computed(() => {
    const rate = Math.max(0, Number(this.data().bcvRate) || 0);
    return this.data().totalUsd * rate;
  });

  readonly importantNote = computed(() =>
    resolveBudgetImportantNote(this.data().extraNote),
  );

  readonly paymentBeneficiaryLines = computed(() => {
    const raw = (this.data().paymentBeneficiary || DEFAULT_BUDGET_SETTINGS.paymentBeneficiary).trim();
    return raw
      .split(/\s*·\s*|\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
  });

  readonly displayTherapistName = computed(
    () => this.data().therapistName.trim() || DEFAULT_BUDGET_SETTINGS.therapistName,
  );

  readonly displayTherapistTitle = computed(
    () => this.data().therapistTitle.trim() || DEFAULT_BUDGET_SETTINGS.therapistTitle,
  );

  readonly displayTherapistCredentials = computed(
    () =>
      this.data().therapistCredentials.trim() ||
      DEFAULT_BUDGET_SETTINGS.therapistCredentials,
  );
}
