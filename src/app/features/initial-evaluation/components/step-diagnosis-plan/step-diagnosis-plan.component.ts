import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { Step5FormGroup } from '../../evaluation-form.types';
import { SUGGESTED_THERAPY_OPTIONS } from '../../initial-evaluation.models';

const DIAGNOSIS_TEMPLATES = [
  {
    label: 'Limitación articular + dolor',
    template:
      'Deficiencia de movilidad articular y dolor al movimiento activo en [zona] que limita las actividades de la vida diaria.',
  },
  {
    label: 'Déficit de fuerza + inestabilidad',
    template:
      'Déficit de fuerza muscular y control propioceptivo en [zona] secundario a lesión musculoesquelética, con limitación para la carga.',
  },
  {
    label: 'Síndrome miofascial / contractura',
    template:
      'Disfunción miofascial y restricción de tejido blando en [zona] asociada a sobrecarga postural, con dolor irradiado/localizado.',
  },
] as const;

@Component({
  selector: 'app-step-diagnosis-plan',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmTextarea,
    HlmBadgeImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-diagnosis-plan.component.html',
})
export class StepDiagnosisPlanComponent {
  readonly form = input.required<Step5FormGroup>();
  readonly attempted = input<boolean>(false);
  readonly affectedZones = input<string[]>([]);

  protected readonly diagnosisTemplates = DIAGNOSIS_TEMPLATES;
  protected readonly suggestedTherapiesList = SUGGESTED_THERAPY_OPTIONS;
  protected readonly sessionQuickOptions = [5, 10, 15, 20];

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }

  protected applyFunctionalTemplate(template: string): void {
    const zonesText = this.affectedZones().join(', ') || 'la zona afectada';
    const filled = template.replace('[zona]', zonesText);
    this.form().controls.functionalDiagnosis.setValue(filled);
    this.form().controls.functionalDiagnosis.markAsTouched();
  }

  protected toggleTherapy(label: string): void {
    const ctrl = this.form().controls.suggestedTherapies;
    const current = ctrl.value;
    const next = current.includes(label) ? current.filter((i) => i !== label) : [...current, label];
    ctrl.setValue(next);
    ctrl.markAsTouched();
  }

  protected setRecommendedSessions(count: number): void {
    this.form().controls.recommendedSessions.setValue(count);
    this.form().controls.recommendedSessions.markAsTouched();
  }

  protected chipClass(active: boolean): string {
    return active
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5';
  }
}
