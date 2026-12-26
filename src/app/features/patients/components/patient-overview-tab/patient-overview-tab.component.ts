import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { Patient, PatientTreatmentBalance } from '../../../../models/clinic.models';
import { STATUS_BADGE_CLASSES } from '../../patients.utils';

export interface BillableBalanceRow {
  key: string;
  label: string;
  isPlus: boolean;
  paid: number;
  used: number;
  balance: number;
}

@Component({
  selector: 'app-patient-overview-tab',
  imports: [HlmCardImports, HlmBadgeImports, HlmButton, HlmTableImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-overview-tab.component.html',
})
export class PatientOverviewTabComponent {
  readonly patient = input.required<Patient>();
  readonly balance = input.required<PatientTreatmentBalance>();
  readonly treatmentStartDateFormatted = input<string | null>(null);
  readonly treatmentWeeks = input.required<number>();
  readonly canManageHistories = input<boolean>(false);

  readonly openEvolutionTab = output<void>();
  readonly startEvaluation = output<void>();

  protected readonly badgeClasses = STATUS_BADGE_CLASSES;

  protected readonly billableRows = computed<BillableBalanceRow[]>(() => {
    const bal = this.balance();
    const rows: BillableBalanceRow[] = [
      {
        key: '__sessions__',
        label: 'Sesiones de Fisioterapia',
        isPlus: false,
        paid: bal.sessionsPaid,
        used: bal.sessionsUsed,
        balance: bal.sessionsBalance,
      },
    ];

    for (const ex of bal.extras) {
      rows.push({
        key: ex.key,
        label: ex.label,
        isPlus: true,
        paid: ex.paid,
        used: ex.used,
        balance: ex.balance,
      });
    }

    return rows;
  });

  protected readonly hasAnyDebt = computed(() =>
    this.billableRows().some((r) => r.balance < 0),
  );

  protected readonly hasAnyCredit = computed(() =>
    this.billableRows().some((r) => r.balance > 0),
  );

  protected readonly hasAnyActivity = computed(() =>
    this.billableRows().some((r) => r.paid > 0 || r.used > 0),
  );
}
