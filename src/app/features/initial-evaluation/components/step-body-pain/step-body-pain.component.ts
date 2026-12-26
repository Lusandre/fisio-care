import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HybridTagSelectorComponent } from '../../../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { BodyMapSvgComponent } from '../../body-map-svg.component';
import { EvaluationCatalogService } from '../../evaluation-catalog.service';
import { Step3FormGroup } from '../../evaluation-form.types';
import {
  ANOMALOUS_SENSATION_CHIPS,
  EVA_SCALE,
  PAIN_BEHAVIOR_CHIPS,
  PAIN_DEPTH_OPTIONS,
  PAIN_PHASE_OPTIONS,
  PAIN_TYPE_CHIPS,
  PainDepth,
  PainPhase,
} from '../../initial-evaluation.models';

@Component({
  selector: 'app-step-body-pain',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    BodyMapSvgComponent,
    HybridTagSelectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-body-pain.component.html',
})
export class StepBodyPainComponent {
  protected readonly catalogService = inject(EvaluationCatalogService);

  readonly form = input.required<Step3FormGroup>();
  readonly attempted = input<boolean>(false);

  protected readonly evaScale = EVA_SCALE;
  protected readonly painDepthOptions = PAIN_DEPTH_OPTIONS;
  protected readonly painPhaseOptions = PAIN_PHASE_OPTIONS;
  protected readonly painTypeChips = PAIN_TYPE_CHIPS;
  protected readonly anomalousChips = ANOMALOUS_SENSATION_CHIPS;
  protected readonly painBehaviorChips = PAIN_BEHAVIOR_CHIPS;

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected toggleAffectedZone(zoneId: string): void {
    this.toggleArrayControlChip(this.form().controls.affectedZones, zoneId);
  }

  protected setEvaIntensity(level: number): void {
    this.form().controls.evaIntensity.setValue(level);
    this.form().controls.evaIntensity.markAsTouched();
    this.form().controls.evaIntensity.markAsDirty();
  }

  protected togglePainDepth(depth: PainDepth): void {
    const ctrl = this.form().controls.painDepth;
    ctrl.setValue(ctrl.value === depth ? null : depth);
    ctrl.markAsTouched();
    ctrl.markAsDirty();
  }

  protected togglePainPhase(phase: PainPhase): void {
    const ctrl = this.form().controls.painPhase;
    ctrl.setValue(ctrl.value === phase ? null : phase);
    ctrl.markAsTouched();
    ctrl.markAsDirty();
  }

  protected toggleArrayControlChip(ctrl: FormControl<string[]>, value: string): void {
    const current = ctrl.value;
    const next = current.includes(value) ? current.filter((i) => i !== value) : [...current, value];
    ctrl.setValue(next);
    ctrl.markAsTouched();
    ctrl.markAsDirty();
  }

  protected toggleAnomalousSensation(value: string): void {
    const ctrl = this.form().controls.anomalousSensations;
    if (value === 'Ninguna') {
      ctrl.setValue(ctrl.value.includes('Ninguna') ? [] : ['Ninguna']);
      ctrl.markAsTouched();
      ctrl.markAsDirty();
      return;
    }
    const withoutNone = ctrl.value.filter((i) => i !== 'Ninguna');
    const next = withoutNone.includes(value)
      ? withoutNone.filter((i) => i !== value)
      : [...withoutNone, value];
    ctrl.setValue(next);
    ctrl.markAsTouched();
    ctrl.markAsDirty();
  }

  protected setInterruptsSleep(value: boolean): void {
    this.form().controls.interruptsSleep.setValue(value);
    this.form().controls.interruptsSleep.markAsTouched();
    this.form().controls.interruptsSleep.markAsDirty();
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }

  protected evaButtonClass(level: number, isSelected: boolean): string {
    if (level <= 3) {
      return isSelected
        ? 'bg-emerald-700 text-white border-emerald-800 ring-2 ring-emerald-500/30'
        : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800 dark:hover:bg-emerald-950/70';
    }
    if (level <= 6) {
      return isSelected
        ? 'bg-amber-400 text-amber-950 border-amber-500 ring-2 ring-amber-500/30'
        : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 dark:hover:bg-amber-950/70';
    }
    return isSelected
      ? 'bg-rose-700 text-white border-rose-800 ring-2 ring-rose-500/30'
      : 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800 dark:hover:bg-rose-950/70';
  }
}
