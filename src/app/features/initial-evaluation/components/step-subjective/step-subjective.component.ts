import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy, lucideHistory } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { DiagnosisSelectorComponent } from '../../../../shared/components/diagnosis-selector/diagnosis-selector.component';
import { HybridTagSelectorComponent } from '../../../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { EvaluationCatalogService } from '../../evaluation-catalog.service';
import { Step2FormGroup } from '../../evaluation-form.types';
import {
  FAMILY_HISTORY_CHIPS,
  InitialEvaluationRecord,
  PREVIOUS_TREATMENTS_CHIPS,
  formatIsoToEsDate,
} from '../../initial-evaluation.models';

@Component({
  selector: 'app-step-subjective',
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmSelectImports,
    HlmCardImports,
    HlmFieldImports,
    HlmButtonImports,
    HlmBadgeImports,
    HlmInput,
    HlmTextarea,
    DiagnosisSelectorComponent,
    HybridTagSelectorComponent,
  ],
  providers: [provideIcons({ lucideHistory, lucideCopy, lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-subjective.component.html',
})
export class StepSubjectiveComponent {
  protected readonly catalogService = inject(EvaluationCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  private copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly copiedFromHistory = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    });
  }

  readonly form = input.required<Step2FormGroup>();
  readonly attempted = input<boolean>(false);
  readonly requiresPersonalHistoryDetail = input<boolean>(false);
  readonly hidePersonalHistoryNotes = input<boolean>(false);
  readonly hideFamilyHistoryNotes = input<boolean>(false);
  readonly hidePreviousTreatmentsNotes = input<boolean>(false);
  readonly hidePharmacologicalNotes = input<boolean>(false);
  readonly pastHistories = input<InitialEvaluationRecord[]>([]);
  readonly selectedReferencedHistoryNumber = input<string>('');

  readonly copyAntecedentsFromHistory = output<InitialEvaluationRecord>();

  protected readonly familyHistoryOptions = [...FAMILY_HISTORY_CHIPS];
  protected readonly previousTreatmentsOptions = [...PREVIOUS_TREATMENTS_CHIPS];

  protected readonly selectedReferencedHistory = computed<InitialEvaluationRecord | null>(
    () => {
      const num = this.selectedReferencedHistoryNumber();
      if (!num) return null;
      return this.pastHistories().find((h) => h.historyNumber === num) ?? null;
    },
  );

  protected readonly historyItemToString = (num: string): string => {
    if (!num || num === 'none') return 'Sin historia previa referenciada';
    const h = this.pastHistories().find((rec) => rec.historyNumber === num);
    return h
      ? `${h.historyNumber} · ${formatIsoToEsDate(h.admissionDate)} · ${h.medicalDiagnosis}`
      : num;
  };

  protected formatDate(iso: string): string {
    return formatIsoToEsDate(iso);
  }

  protected onReferencedHistoryChange(val: string | null | undefined): void {
    const next = !val || val === 'none' ? '' : val;
    this.form().controls.referencedHistoryNumber.setValue(next);
    this.form().controls.referencedHistoryNumber.markAsDirty();
  }

  protected onCopyAntecedents(hist: InitialEvaluationRecord): void {
    this.copyAntecedentsFromHistory.emit(hist);
    this.copiedFromHistory.set(hist.historyNumber);
    if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    this.copyFeedbackTimer = setTimeout(() => this.copiedFromHistory.set(null), 3000);
  }

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }
}
