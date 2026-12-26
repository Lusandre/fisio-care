import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ClinicalTestResult } from '../../../../models/clinical-tests.models';
import { ClinicalTestCatalogService } from '../../../../services/clinical-test-catalog.service';
import { Step4FormGroup } from '../../evaluation-form.types';
import { StepPhysicalExamComponent } from './step-physical-exam.component';

function createStep4Form(fb: FormBuilder): Step4FormGroup {
  return fb.nonNullable.group({
    paraclinicalTags: [[] as string[]],
    paraclinicalNotes: [''],
    paraclinicalDetails: fb.nonNullable.control<Record<string, string>>({}),
    gaitPostureTags: [[] as string[]],
    gaitPostureNotes: [''],
    amaConserved: [true],
    amaMeasurements: fb.array<Step4FormGroup['controls']['amaMeasurements']['controls'][number]>([]),
    palpationTags: [[] as string[]],
    palpationNotes: [''],
    specialTests: fb.array<Step4FormGroup['controls']['specialTests']['controls'][number]>([]),
    examResults: [[] as ClinicalTestResult[]],
    neurologicalTags: [[] as string[]],
    neurologicalNotes: [''],
  });
}

describe('StepPhysicalExamComponent', () => {
  let fixture: ComponentFixture<StepPhysicalExamComponent>;
  let component: StepPhysicalExamComponent;
  let fb: FormBuilder;
  let form: Step4FormGroup;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepPhysicalExamComponent],
      providers: [
        {
          provide: ClinicalTestCatalogService,
          useValue: {
            regions: [],
            getDefinitionsByRegion: vi.fn().mockReturnValue([]),
          },
        },
      ],
    }).compileComponents();

    fb = TestBed.inject(FormBuilder);
    form = createStep4Form(fb);

    fixture = TestBed.createComponent(StepPhysicalExamComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
  });

  it('should create and emit autocompleteNormal immediately when no exam data exists', () => {
    const spy = vi.fn();
    component.autocompleteNormal.subscribe(spy);

    const internal = component as unknown as {
      requestAutocompleteNormal: () => void;
      pendingConfirmAction: () => string | null;
    };

    expect(component).toBeTruthy();
    internal.requestAutocompleteNormal();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(internal.pendingConfirmAction()).toBeNull();
  });

  it('should ask confirmation before autocompleteNormal when exam data already exists', () => {
    form.controls.palpationNotes.setValue('Contractura trapecio');
    const spy = vi.fn();
    component.autocompleteNormal.subscribe(spy);

    const internal = component as unknown as {
      requestAutocompleteNormal: () => void;
      confirmPendingAction: () => void;
      pendingConfirmAction: () => string | null;
    };

    internal.requestAutocompleteNormal();
    expect(spy).not.toHaveBeenCalled();
    expect(internal.pendingConfirmAction()).toBe('normal');

    internal.confirmPendingAction();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(internal.pendingConfirmAction()).toBeNull();
  });

  it('should toggle AMA row laterality, pain, and Daniels strength', () => {
    form.controls.amaMeasurements.push(
      fb.nonNullable.group({
        joint: ['Flexión Hombro', Validators.required],
        laterality: ['' as '' | 'Derecha' | 'Izquierda' | 'Bilateral'],
        activeRom: fb.control<number | null>(120),
        passiveRom: fb.control<number | null>(140),
        danielsStrength: [4, Validators.required],
        painOnMovement: [false],
      }),
    );

    const internal = component as unknown as {
      toggleAmaLaterality: (idx: number, side: 'Derecha' | 'Izquierda' | 'Bilateral') => void;
      toggleAmaPain: (idx: number) => void;
      onDanielsChange: (idx: number, val: number) => void;
    };

    internal.toggleAmaLaterality(0, 'Derecha');
    expect(form.controls.amaMeasurements.at(0).controls.laterality.value).toBe('Derecha');
    internal.toggleAmaLaterality(0, 'Derecha');
    expect(form.controls.amaMeasurements.at(0).controls.laterality.value).toBe('');

    internal.toggleAmaPain(0);
    expect(form.controls.amaMeasurements.at(0).controls.painOnMovement.value).toBe(true);

    internal.onDanielsChange(0, 3);
    expect(form.controls.amaMeasurements.at(0).controls.danielsStrength.value).toBe(3);
  });

  it('should filter paraclinical studies excluding No aporta', () => {
    form.controls.paraclinicalTags.setValue(['No aporta', 'Resonancia', 'Rayos X']);
    const internal = component as unknown as { selectedParaclinicalStudies: () => string[] };
    expect(internal.selectedParaclinicalStudies()).toEqual(['Resonancia', 'Rayos X']);
  });
});
