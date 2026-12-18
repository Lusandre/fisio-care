import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSparkles, lucideTrash2 } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { ClinicalTestRegion, ClinicalTestResult } from '../../../../models/clinical-tests.models';
import { CatalogComboboxComponent } from '../../../../shared/components/catalog-combobox/catalog-combobox.component';
import { HybridTagSelectorComponent } from '../../../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { EvaluationCatalogService, ZonePresetResult } from '../../evaluation-catalog.service';
import { Step4FormGroup } from '../../evaluation-form.types';
import {
  DANIELS_GRADES,
  EXAM_LATERALITY_OPTIONS,
  ExamLaterality,
} from '../../initial-evaluation.models';
import { ClinicalTestsPanelComponent } from '../clinical-tests-panel/clinical-tests-panel.component';

@Component({
  selector: 'app-step-physical-exam',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmButton,
    HlmFieldImports,
    HlmInput,
    HlmSelectImports,
    HybridTagSelectorComponent,
    CatalogComboboxComponent,
    ClinicalTestsPanelComponent,
    NgIcon,
  ],
  providers: [
    provideIcons({
      lucidePlus,
      lucideTrash2,
      lucideSparkles,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-physical-exam.component.html',
})
export class StepPhysicalExamComponent {
  protected readonly catalogService = inject(EvaluationCatalogService);

  readonly form = input.required<Step4FormGroup>();
  readonly zonePresets = input<ZonePresetResult | null>(null);
  readonly suggestedTestRegion = input<ClinicalTestRegion>('hombro');
  readonly hideParaclinicalNotes = input<boolean>(false);
  readonly hideGaitPostureNotes = input<boolean>(false);
  readonly hidePalpationNotes = input<boolean>(false);
  readonly hideNeurologicalNotes = input<boolean>(false);

  readonly autocompleteNormal = output<void>();
  readonly amaConservedChange = output<boolean>();
  readonly applyPresets = output<{ movements: string[]; tests: string[] }>();
  readonly addAmaRow = output<void>();
  readonly removeAmaRow = output<number>();
  readonly examResultsChange = output<ClinicalTestResult[]>();
  readonly addSpecialTestRow = output<void>();
  readonly removeSpecialTestRow = output<number>();

  protected readonly danielsGrades = DANIELS_GRADES;
  protected readonly lateralityOptions = EXAM_LATERALITY_OPTIONS;

  protected selectedParaclinicalStudies(): string[] {
    return (this.form().controls.paraclinicalTags.value ?? []).filter(
      (tag) => tag.trim() !== '' && tag !== 'No aporta',
    );
  }

  protected getParaclinicalDetail(study: string): string {
    return this.form().controls.paraclinicalDetails.value?.[study] ?? '';
  }

  protected onParaclinicalDetailInput(study: string, value: string): void {
    const ctrl = this.form().controls.paraclinicalDetails;
    const next = { ...(ctrl.value ?? {}), [study]: value };
    ctrl.setValue(next);
    ctrl.markAsDirty();
  }

  protected toggleAmaLaterality(index: number, side: ExamLaterality): void {
    const ctrl = this.form().controls.amaMeasurements.at(index)?.controls.laterality;
    if (!ctrl) return;
    ctrl.setValue(ctrl.value === side ? '' : side);
  }

  protected toggleSpecialTestLaterality(index: number, side: ExamLaterality): void {
    const ctrl = this.form().controls.specialTests.at(index)?.controls.laterality;
    if (!ctrl) return;
    ctrl.setValue(ctrl.value === side ? '' : side);
  }

  protected readonly danielsItemToString = (grade: number): string => `${grade}/5`;

  protected onDanielsChange(
    index: number,
    value: number | number[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next === null || next === undefined) return;
    this.form().controls.amaMeasurements.at(index)?.controls.danielsStrength.setValue(Number(next));
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }
}
