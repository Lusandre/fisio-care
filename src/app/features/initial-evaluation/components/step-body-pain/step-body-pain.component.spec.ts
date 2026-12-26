import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach } from 'vitest';
import { Step3FormGroup } from '../../evaluation-form.types';
import { PainDepth, PainPhase } from '../../initial-evaluation.models';
import { StepBodyPainComponent } from './step-body-pain.component';

function createStep3Form(fb: FormBuilder): Step3FormGroup {
  return fb.nonNullable.group({
    affectedZones: [[] as string[]],
    evaIntensity: fb.control<number | null>(null, [Validators.required]),
    painDepth: fb.control<PainDepth | null>(null),
    painPhase: fb.control<PainPhase | null>(null),
    painTypes: [[] as string[]],
    anomalousSensations: [[] as string[]],
    painBehaviorTags: [[] as string[]],
    painBehaviorNotes: [''],
    interruptsSleep: [false],
    sleepNotes: [''],
    aggravatingFactors: [[] as string[]],
    mitigatingFactors: [[] as string[]],
    functionalLimitations: [[] as string[]],
  });
}

describe('StepBodyPainComponent', () => {
  let fixture: ComponentFixture<StepBodyPainComponent>;
  let component: StepBodyPainComponent;
  let form: Step3FormGroup;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepBodyPainComponent],
    }).compileComponents();

    const fb = TestBed.inject(FormBuilder);
    form = createStep3Form(fb);

    fixture = TestBed.createComponent(StepBodyPainComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
  });

  it('should create and report EVA validation error when attempted', () => {
    const internal = component as unknown as { showError: (c: unknown) => boolean };
    expect(component).toBeTruthy();
    expect(internal.showError(form.controls.evaIntensity)).toBe(false);

    fixture.componentRef.setInput('attempted', true);
    fixture.detectChanges();
    expect(internal.showError(form.controls.evaIntensity)).toBe(true);
  });

  it('should set EVA intensity and toggle zones, depth, and phase', () => {
    const internal = component as unknown as {
      setEvaIntensity: (v: number) => void;
      toggleAffectedZone: (z: string) => void;
      togglePainDepth: (d: PainDepth) => void;
      togglePainPhase: (p: PainPhase) => void;
    };

    internal.setEvaIntensity(7);
    expect(form.controls.evaIntensity.value).toBe(7);

    internal.toggleAffectedZone('Hombro Der.');
    expect(form.controls.affectedZones.value).toEqual(['Hombro Der.']);
    internal.toggleAffectedZone('Hombro Der.');
    expect(form.controls.affectedZones.value).toEqual([]);

    internal.togglePainDepth('Profundo');
    expect(form.controls.painDepth.value).toBe('Profundo');
    internal.togglePainDepth('Profundo');
    expect(form.controls.painDepth.value).toBeNull();

    internal.togglePainPhase('Crónica');
    expect(form.controls.painPhase.value).toBe('Crónica');
  });

  it('should handle exclusive Ninguna anomalous sensation toggle', () => {
    const internal = component as unknown as {
      toggleAnomalousSensation: (v: string) => void;
    };

    internal.toggleAnomalousSensation('Hormigueo');
    internal.toggleAnomalousSensation('Adormecimiento');
    expect(form.controls.anomalousSensations.value).toEqual(['Hormigueo', 'Adormecimiento']);

    internal.toggleAnomalousSensation('Ninguna');
    expect(form.controls.anomalousSensations.value).toEqual(['Ninguna']);

    internal.toggleAnomalousSensation('Hormigueo');
    expect(form.controls.anomalousSensations.value).toEqual(['Hormigueo']);
  });

  it('should return semantic EVA button classes by severity tier', () => {
    const internal = component as unknown as {
      evaButtonClass: (lvl: number, selected: boolean) => string;
    };
    expect(internal.evaButtonClass(2, true)).toContain('bg-emerald-700');
    expect(internal.evaButtonClass(5, true)).toContain('bg-amber-400');
    expect(internal.evaButtonClass(9, true)).toContain('bg-rose-700');
  });
});
