import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideFileText, lucidePencil, lucidePlus, lucidePrinter } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { Patient } from '../../../../models/clinic.models';
import {
  ClinicalTestResult,
  formatClinicalTestResultSummary,
} from '../../../../models/clinical-tests.models';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';

@Component({
  selector: 'app-patient-histories-tab',
  imports: [RouterLink, NgIcon, HlmCardImports, HlmButton, HlmBadgeImports],
  providers: [provideIcons({ lucidePlus, lucideFileText, lucidePrinter, lucidePencil })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './patient-histories-tab.component.html',
})
export class PatientHistoriesTabComponent {
  readonly patient = input.required<Patient>();
  readonly histories = input.required<InitialEvaluationRecord[]>();
  readonly canManageHistories = input<boolean>(false);
  readonly existingHistoryNumbers = input.required<ReadonlySet<string>>();

  readonly createHistory = output<void>();
  readonly previewHistory = output<InitialEvaluationRecord>();
  readonly editHistory = output<InitialEvaluationRecord>();
  readonly openReferencedHistory = output<string>();

  protected formatEsDate(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
  }

  protected evaBadgeClass(eva: number): string {
    if (eva >= 7) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (eva >= 4) return 'border-amber-200 bg-amber-50 text-amber-800';
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }

  protected isAlertHistoryTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return (
      lower.includes('alergia') ||
      lower.includes('cirug') ||
      lower.includes('marcapaso') ||
      lower.includes('implante')
    );
  }

  protected formatPainMeta(hist: InitialEvaluationRecord): string {
    return [hist.painPhase, hist.painDepth].filter(Boolean).join(' · ');
  }

  protected hasReferenced(historyNumber: string): boolean {
    return this.existingHistoryNumbers().has(historyNumber.trim().toUpperCase());
  }

  protected formatExamResult(res: ClinicalTestResult): string {
    if (res.kind === 'binary') {
      return res.value === 'Positivo (+)' ? '+' : '−';
    }
    return formatClinicalTestResultSummary(res);
  }

  protected examResultBadgeClass(res: ClinicalTestResult): string {
    if (res.kind === 'binary') {
      return res.value === 'Positivo (+)'
        ? 'border-rose-200 bg-rose-50 text-rose-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
    return 'border-primary/25 bg-primary/5 text-foreground';
  }
}
