import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, Validators } from '@angular/forms';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Step2FormGroup } from '../../evaluation-form.types';
import { InitialEvaluationRecord } from '../../initial-evaluation.models';
import { StepSubjectiveComponent } from './step-subjective.component';

function createStep2Form(fb: FormBuilder): Step2FormGroup {
  return fb.nonNullable.group({
    medicalDiagnosis: ['', [Validators.required, Validators.minLength(5)]],
    referencedHistoryNumber: [''],
    personalHistoryTags: [[] as string[]],
    personalHistoryNotes: [''],
    familyHistoryTags: [[] as string[]],
    familyHistoryNotes: [''],
    previousTreatmentsTags: [[] as string[]],
    previousTreatmentsNotes: [''],
    pharmacologicalTags: [[] as string[]],
    pharmacologicalNotes: [''],
    anamnesis: ['', [Validators.required, Validators.minLength(15)]],
  });
}

function mockHistory(historyNumber: string): InitialEvaluationRecord {
  return {
    historyNumber,
    admissionDate: '2026-01-10',
    fullName: 'Ana Pérez',
    cedulaPrefix: 'V-',
    cedulaNumber: '12.345.678',
    birthDate: '1990-01-01',
    age: 36,
    dominantHand: 'Diestro',
    occupation: 'Docente',
    mobilePhone: '04141234567',
    address: 'Caracas',
    email: '',
    referredBy: '',
    medicalDiagnosis: 'Esguince de tobillo',
    personalHistoryTags: ['Hipertensión'],
    personalHistoryNotes: 'En control',
    pharmacologicalTags: ['Losartán'],
    pharmacologicalNotes: '50mg',
    anamnesis: 'Caída hace 3 días.',
    affectedZones: ['Tobillo / Pie Der.'],
    evaIntensity: 5,
    painTypes: [],
    painDepth: null,
    painPhase: null,
    anomalousSensations: [],
    painBehaviorTags: [],
    painBehaviorNotes: '',
    interruptsSleep: false,
    sleepNotes: '',
    aggravatingFactors: [],
    mitigatingFactors: [],
    functionalLimitations: [],
    paraclinicalTags: [],
    paraclinicalNotes: '',
    gaitPostureTags: [],
    gaitPostureNotes: '',
    amaMeasurements: [],
    palpationTags: [],
    palpationNotes: '',
    specialTests: [],
    neurologicalTags: [],
    neurologicalNotes: '',
    functionalDiagnosis: '',
    suggestedTherapies: [],
    recommendedSessions: null,
  };
}

describe('StepSubjectiveComponent', () => {
  let fixture: ComponentFixture<StepSubjectiveComponent>;
  let component: StepSubjectiveComponent;
  let form: Step2FormGroup;
  const pastHistory = mockHistory('HIST-2026-005');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepSubjectiveComponent],
    }).compileComponents();

    const fb = TestBed.inject(FormBuilder);
    form = createStep2Form(fb);

    fixture = TestBed.createComponent(StepSubjectiveComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput('pastHistories', [pastHistory]);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should create and resolve selectedReferencedHistory', () => {
    const internal = component as unknown as {
      selectedReferencedHistory: () => InitialEvaluationRecord | null;
      historyItemToString: (num: string) => string;
    };

    expect(component).toBeTruthy();
    expect(internal.selectedReferencedHistory()).toBeNull();
    expect(internal.historyItemToString('none')).toBe('Sin historia previa referenciada');

    fixture.componentRef.setInput('selectedReferencedHistoryNumber', 'HIST-2026-005');
    fixture.detectChanges();
    expect(internal.selectedReferencedHistory()?.historyNumber).toBe('HIST-2026-005');
    expect(internal.historyItemToString('HIST-2026-005')).toContain('Esguince de tobillo');
  });

  it('should update referencedHistoryNumber control on change', () => {
    const internal = component as unknown as {
      onReferencedHistoryChange: (v: string | null) => void;
    };

    internal.onReferencedHistoryChange('HIST-2026-005');
    expect(form.controls.referencedHistoryNumber.value).toBe('HIST-2026-005');

    internal.onReferencedHistoryChange('none');
    expect(form.controls.referencedHistoryNumber.value).toBe('');
  });

  it('should emit copyAntecedentsFromHistory and show temporary feedback', () => {
    vi.useFakeTimers();
    const spy = vi.fn();
    component.copyAntecedentsFromHistory.subscribe(spy);

    const internal = component as unknown as {
      onCopyAntecedents: (h: InitialEvaluationRecord) => void;
      copiedFromHistory: () => string | null;
    };

    internal.onCopyAntecedents(pastHistory);
    expect(spy).toHaveBeenCalledWith(pastHistory);
    expect(internal.copiedFromHistory()).toBe('HIST-2026-005');

    vi.advanceTimersByTime(3100);
    expect(internal.copiedFromHistory()).toBeNull();
  });
});
