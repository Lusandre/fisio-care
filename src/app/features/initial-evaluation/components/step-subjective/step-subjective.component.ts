import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { DiagnosisSelectorComponent } from '../../../../shared/components/diagnosis-selector/diagnosis-selector.component';
import { HybridTagSelectorComponent } from '../../../../shared/components/hybrid-tag-selector/hybrid-tag-selector.component';
import { EvaluationCatalogService } from '../../evaluation-catalog.service';
import { Step2FormGroup } from '../../evaluation-form.types';

@Component({
  selector: 'app-step-subjective',
  imports: [
    ReactiveFormsModule,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmTextarea,
    DiagnosisSelectorComponent,
    HybridTagSelectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './step-subjective.component.html',
})
export class StepSubjectiveComponent {
  protected readonly catalogService = inject(EvaluationCatalogService);

  readonly form = input.required<Step2FormGroup>();
  readonly attempted = input<boolean>(false);
  readonly requiresPersonalHistoryDetail = input<boolean>(false);
  readonly hidePersonalHistoryNotes = input<boolean>(false);
  readonly hidePharmacologicalNotes = input<boolean>(false);

  protected showError(control: AbstractControl): boolean {
    return control.invalid && (control.touched || this.attempted());
  }
}
