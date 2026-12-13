import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { Patient, PatientTreatmentBalance } from '../../../../models/clinic.models';

export interface AppliedTherapyAuditItem {
  name: string;
  count: number;
  hasAdditionalCharge: boolean;
}

@Component({
  selector: 'app-patient-overview-tab',
  imports: [HlmCardImports, HlmBadgeImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-overview-tab.component.html',
})
export class PatientOverviewTabComponent {
  readonly patient = input.required<Patient>();
  readonly balance = input.required<PatientTreatmentBalance>();
  readonly totalSessionsCompleted = input.required<number>();
  readonly treatmentStartDateFormatted = input<string | null>(null);
  readonly treatmentWeeks = input.required<number>();
  readonly totalPlusTreatments = input.required<number>();
  readonly appliedTherapiesAudit = input.required<AppliedTherapyAuditItem[]>();
}
