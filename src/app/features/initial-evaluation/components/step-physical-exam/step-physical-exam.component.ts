import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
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
  readonly attempted = input<boolean>(false);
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
  protected readonly pendingConfirmAction = signal<'normal' | 'amaConserved' | null>(null);

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected hasExistingExamData(): boolean {
    const f = this.form().getRawValue();
    return (
      f.amaMeasurements.length > 0 ||
      f.paraclinicalTags.some((t) => t !== 'No aporta') ||
      f.paraclinicalNotes.trim().length > 0 ||
      Object.values(f.paraclinicalDetails ?? {}).some((v) => v.trim().length > 0) ||
      f.gaitPostureTags.some((t) => t !== 'Sin alteraciones') ||
      f.gaitPostureNotes.trim().length > 0 ||
      f.palpationTags.some((t) => t !== 'Sin hallazgos') ||
      f.palpationNotes.trim().length > 0 ||
      f.neurologicalTags.some((t) => t !== 'Conservadas / Sin déficit') ||
      f.neurologicalNotes.trim().length > 0
    );
  }

  protected requestAutocompleteNormal(): void {
    if (this.hasExistingExamData()) {
      this.pendingConfirmAction.set('normal');
      return;
    }
    this.autocompleteNormal.emit();
  }

  protected requestAmaConserved(conserved: boolean): void {
    if (conserved && this.form().controls.amaMeasurements.length > 0) {
      this.pendingConfirmAction.set('amaConserved');
      return;
    }
    this.pendingConfirmAction.set(null);
    this.amaConservedChange.emit(conserved);
  }

  protected confirmPendingAction(): void {
    const action = this.pendingConfirmAction();
    this.pendingConfirmAction.set(null);
    if (action === 'normal') {
      this.autocompleteNormal.emit();
    } else if (action === 'amaConserved') {
      this.amaConservedChange.emit(true);
    }
  }

  protected cancelPendingAction(): void {
    this.pendingConfirmAction.set(null);
  }

  protected selectedParaclinicalStudies(): string[] {
    return (this.form().controls.paraclinicalTags.value ?? []).filter(
      (tag) => tag.trim() !== '' && tag !== 'No aporta',
    );
  }

  protected getParaclinicalDetail(study: string): string {
    return this.form().controls.paraclinicalDetails.value?.[study] ?? '';
  }

  protected onParaclinicalDetailEvent(study: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const ctrl = this.form().controls.paraclinicalDetails;
    const next = { ...(ctrl.value ?? {}), [study]: value };
    ctrl.setValue(next);
    ctrl.markAsDirty();
  }

  protected toggleAmaLaterality(index: number, side: ExamLaterality): void {
    const ctrl = this.form().controls.amaMeasurements.at(index)?.controls.laterality;
    if (!ctrl) return;
    ctrl.setValue(ctrl.value === side ? '' : side);
    ctrl.markAsDirty();
  }

  protected toggleAmaPain(index: number): void {
    const ctrl = this.form().controls.amaMeasurements.at(index)?.controls.painOnMovement;
    if (!ctrl) return;
    ctrl.setValue(!ctrl.value);
    ctrl.markAsDirty();
  }

  protected toggleSpecialTestLaterality(index: number, side: ExamLaterality): void {
    const ctrl = this.form().controls.specialTests.at(index)?.controls.laterality;
    if (!ctrl) return;
    ctrl.setValue(ctrl.value === side ? '' : side);
    ctrl.markAsDirty();
  }

  protected setSpecialTestResult(index: number, result: 'Positivo (+)' | 'Negativo (-)'): void {
    const ctrl = this.form().controls.specialTests.at(index)?.controls.result;
    if (!ctrl) return;
    ctrl.setValue(result);
    ctrl.markAsDirty();
  }

  protected readonly danielsItemToString = (grade: number): string => `${grade}/5`;

  protected onDanielsChange(
    index: number,
    value: number | number[] | null | undefined,
  ): void {
    const next = Array.isArray(value) ? value[0] : value;
    if (next === null || next === undefined) return;
    const ctrl = this.form().controls.amaMeasurements.at(index)?.controls.danielsStrength;
    if (!ctrl) return;
    ctrl.setValue(Number(next));
    ctrl.markAsDirty();
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }
}
