import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCopy, lucideHistory } from '@ng-icons/lucide';
import { BrnSelectImports } from '@spartan-ng/brain/select';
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
} from '../../initial-evaluation.models';

@Component({
  selector: 'app-step-subjective',
  imports: [
    ReactiveFormsModule,
    NgIcon,
    BrnSelectImports,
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
  providers: [provideIcons({ lucideHistory, lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-subjective.component.html',
})
export class StepSubjectiveComponent {
  protected readonly catalogService = inject(EvaluationCatalogService);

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
      ? `${h.historyNumber} · ${h.admissionDate} · ${h.medicalDiagnosis}`
      : num;
  };

  protected onReferencedHistoryChange(val: string | null | undefined): void {
    const next = !val || val === 'none' ? '' : val;
    this.form().controls.referencedHistoryNumber.setValue(next);
  }

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }
}
