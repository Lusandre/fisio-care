import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BudgetGender, BudgetItem } from '../../../../models/budget.models';
import { formatSpanishDateLong, formatStepText } from '../../../../services/budget.service';

export interface BudgetPreviewData {
  city: string;
  issuedDate: string;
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

  readonly formattedSteps = computed(() =>
    this.data().items.map((item, idx) => formatStepText(idx, item)),
  );
}
