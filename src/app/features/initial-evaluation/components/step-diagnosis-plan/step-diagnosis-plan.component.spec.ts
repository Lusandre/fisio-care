import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach } from 'vitest';
import { Step5FormGroup } from '../../evaluation-form.types';
import { StepDiagnosisPlanComponent } from './step-diagnosis-plan.component';

function createStep5Form(fb: FormBuilder): Step5FormGroup {
  return fb.nonNullable.group({
    functionalDiagnosis: ['', [Validators.required, Validators.minLength(10)]],
    suggestedTherapies: [[] as string[], [Validators.required, Validators.minLength(1)]],
    recommendedSessions: fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(60),
    ]),
  });
}

describe('StepDiagnosisPlanComponent', () => {
  let fixture: ComponentFixture<StepDiagnosisPlanComponent>;
  let component: StepDiagnosisPlanComponent;
  let form: Step5FormGroup;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepDiagnosisPlanComponent],
    }).compileComponents();

    const fb = TestBed.inject(FormBuilder);
    form = createStep5Form(fb);

    fixture = TestBed.createComponent(StepDiagnosisPlanComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('affectedZones', ['Hombro Der.', 'Cuello Anterior']);
    fixture.detectChanges();
  });

  it('should create and apply functional template immediately when diagnosis is empty', () => {
    const internal = component as unknown as {
      diagnosisTemplates: readonly { label: string; template: string }[];
      requestFunctionalTemplate: (tpl: { label: string; template: string }) => void;
      pendingTemplate: () => { label: string; template: string } | null;
    };

    expect(component).toBeTruthy();
    internal.requestFunctionalTemplate(internal.diagnosisTemplates[0]);

    expect(internal.pendingTemplate()).toBeNull();
    expect(form.controls.functionalDiagnosis.value).toContain('Hombro Der., Cuello Anterior');
  });

  it('should require confirmation before overwriting existing diagnosis', () => {
    form.controls.functionalDiagnosis.setValue('Diagnóstico previo existente');
    const internal = component as unknown as {
      diagnosisTemplates: readonly { label: string; template: string }[];
      requestFunctionalTemplate: (tpl: { label: string; template: string }) => void;
      confirmFunctionalTemplate: () => void;
      cancelFunctionalTemplate: () => void;
      pendingTemplate: () => { label: string; template: string } | null;
    };

    internal.requestFunctionalTemplate(internal.diagnosisTemplates[1]);
    expect(internal.pendingTemplate()).toEqual(internal.diagnosisTemplates[1]);

    internal.cancelFunctionalTemplate();
    expect(internal.pendingTemplate()).toBeNull();
    expect(form.controls.functionalDiagnosis.value).toBe('Diagnóstico previo existente');

    internal.requestFunctionalTemplate(internal.diagnosisTemplates[1]);
    internal.confirmFunctionalTemplate();
    expect(internal.pendingTemplate()).toBeNull();
    expect(form.controls.functionalDiagnosis.value).toContain('Déficit de fuerza muscular');
  });

  it('should toggle suggested therapies and set recommended sessions', () => {
    const internal = component as unknown as {
      toggleTherapy: (label: string) => void;
      setRecommendedSessions: (count: number) => void;
    };

    internal.toggleTherapy('Terapia Manual');
    internal.toggleTherapy('Electroterapia');
    expect(form.controls.suggestedTherapies.value).toEqual(['Terapia Manual', 'Electroterapia']);

    internal.toggleTherapy('Terapia Manual');
    expect(form.controls.suggestedTherapies.value).toEqual(['Electroterapia']);

    internal.setRecommendedSessions(15);
    expect(form.controls.recommendedSessions.value).toBe(15);
  });
});
