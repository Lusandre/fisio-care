import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Patient } from '../../models/clinic.models';
import { ClinicStateService } from '../../services/clinic-state.service';
import { ClinicalTestCatalogService } from '../../services/clinical-test-catalog.service';
import { MedicalHistoriesService } from '../../services/medical-histories.service';
import { EvaluationSummaryDialogResult } from './evaluation-summary-modal.component';
import { InitialEvaluationComponent } from './initial-evaluation.component';
import { InitialEvaluationRecord } from './initial-evaluation.models';

describe('InitialEvaluationComponent', () => {
  let fixture: ComponentFixture<InitialEvaluationComponent>;
  let component: InitialEvaluationComponent;
  let historiesSignal: ReturnType<typeof signal<InitialEvaluationRecord[]>>;
  let upsertHistoryMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let dialogClosed$: Subject<EvaluationSummaryDialogResult | undefined>;

  beforeEach(async () => {
    historiesSignal = signal<InitialEvaluationRecord[]>([]);
    upsertHistoryMock = vi.fn().mockResolvedValue(undefined);
    dialogClosed$ = new Subject<EvaluationSummaryDialogResult | undefined>();
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: dialogClosed$.asObservable() });

    await TestBed.configureTestingModule({
      imports: [InitialEvaluationComponent],
      providers: [
        {
          provide: MedicalHistoriesService,
          useValue: {
            histories: historiesSignal,
            upsertHistory: upsertHistoryMock,
          },
        },
        {
          provide: ClinicStateService,
          useValue: {
            patients: signal<Patient[]>([]),
          },
        },
        {
          provide: ClinicalTestCatalogService,
          useValue: {
            regions: [],
            getDefinitionsByRegion: vi.fn().mockReturnValue([]),
            detectRegionFromZones: vi.fn().mockReturnValue('hombro'),
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InitialEvaluationComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('nextHistoryNumber', 'HIST-2026-099');
    fixture.detectChanges();
  });

  function fillValidStep1(): void {
    const internal = component as unknown as {
      step1Form: { patchValue: (v: Record<string, unknown>) => void };
    };
    internal.step1Form.patchValue({
      fullName: 'Carlos Mendoza',
      cedulaPrefix: 'V-',
      cedulaNumber: '18.456.789',
      birthDate: '1992-03-15',
      dominantHand: 'Diestro',
      occupation: 'Ingeniero',
      mobilePhone: '04141234567',
      address: 'Av. Principal de Chacao',
      email: 'carlos@test.com',
    });
  }

  function fillAllValidSteps(): void {
    fillValidStep1();
    const internal = component as unknown as {
      step2Form: { patchValue: (v: Record<string, unknown>) => void };
      step3Form: { patchValue: (v: Record<string, unknown>) => void };
      step5Form: { patchValue: (v: Record<string, unknown>) => void };
    };
    internal.step2Form.patchValue({
      medicalDiagnosis: 'Lumbalgia mecánica aguda',
      anamnesis: 'Dolor lumbar tras esfuerzo físico hace cuatro días.',
    });
    internal.step3Form.patchValue({
      affectedZones: ['Columna Lumbar'],
      evaIntensity: 6,
    });
    internal.step5Form.patchValue({
      functionalDiagnosis: 'Restricción de movilidad lumbar con dolor al flexionar.',
      suggestedTherapies: ['Terapia Manual'],
      recommendedSessions: 10,
    });
  }

  it('should create and initialize with nextHistoryNumber at step 1', () => {
    const internal = component as unknown as {
      currentStep: () => number;
      step1Form: { controls: { historyNumber: { value: string } } };
      isEditMode: () => boolean;
    };
    expect(component).toBeTruthy();
    expect(internal.currentStep()).toBe(1);
    expect(internal.step1Form.controls.historyNumber.value).toBe('HIST-2026-099');
    expect(internal.isEditMode()).toBe(false);
  });

  it('should block advancing from step 1 when required fields are missing', async () => {
    const internal = component as unknown as {
      nextStep: () => Promise<void>;
      currentStep: () => number;
      stepSaveError: () => string | null;
    };

    await internal.nextStep();
    expect(internal.currentStep()).toBe(1);
    expect(internal.stepSaveError()).toContain('Paso 1');
    expect(upsertHistoryMock).not.toHaveBeenCalled();
  });

  it('should persist progress and advance to step 2 when step 1 is valid', async () => {
    fillValidStep1();
    const internal = component as unknown as {
      nextStep: () => Promise<void>;
      currentStep: () => number;
      maxCompletedStep: () => number;
    };

    await internal.nextStep();
    expect(upsertHistoryMock).toHaveBeenCalledTimes(1);
    expect(internal.currentStep()).toBe(2);
    expect(internal.maxCompletedStep()).toBe(1);
  });

  it('should handle AMA rows, special tests, and autocompleteNormalFindings', () => {
    const internal = component as unknown as {
      setAmaConserved: (v: boolean) => void;
      addAmaRow: (joint?: string) => void;
      removeAmaRow: (idx: number) => void;
      addSpecialTestRow: (name?: string) => void;
      removeSpecialTestRow: (idx: number) => void;
      autocompleteNormalFindings: () => void;
      step4Form: {
        controls: {
          amaConserved: { value: boolean };
          amaMeasurements: { length: number };
          specialTests: { length: number };
          paraclinicalTags: { value: string[] };
        };
      };
    };

    internal.setAmaConserved(false);
    expect(internal.step4Form.controls.amaMeasurements.length).toBe(1);

    internal.addAmaRow('Flexión Hombro');
    expect(internal.step4Form.controls.amaMeasurements.length).toBe(2);

    internal.removeAmaRow(0);
    expect(internal.step4Form.controls.amaMeasurements.length).toBe(1);

    internal.addSpecialTestRow('Jobe');
    expect(internal.step4Form.controls.specialTests.length).toBe(1);
    internal.removeSpecialTestRow(0);
    expect(internal.step4Form.controls.specialTests.length).toBe(0);

    internal.autocompleteNormalFindings();
    expect(internal.step4Form.controls.amaConserved.value).toBe(true);
    expect(internal.step4Form.controls.amaMeasurements.length).toBe(0);
    expect(internal.step4Form.controls.paraclinicalTags.value).toEqual(['No aporta']);
  });

  it('should prompt leave confirmation when form has unsaved changes', () => {
    const cancelSpy = vi.fn();
    component.cancelled.subscribe(cancelSpy);

    const internal = component as unknown as {
      requestCancel: () => void;
      confirmLeave: () => boolean;
      confirmDiscardAndLeave: () => void;
      step1Form: { markAsDirty: () => void };
    };

    internal.requestCancel();
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    internal.step1Form.markAsDirty();
    internal.requestCancel();
    expect(internal.confirmLeave()).toBe(true);
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    internal.confirmDiscardAndLeave();
    expect(internal.confirmLeave()).toBe(false);
    expect(cancelSpy).toHaveBeenCalledTimes(2);
  });

  it('should open summary dialog and emit saved on finalize confirmation', async () => {
    fillAllValidSteps();
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    const internal = component as unknown as { finalizeEvaluation: () => void };
    internal.finalizeEvaluation();

    expect(dialogOpenMock).toHaveBeenCalledTimes(1);
    dialogClosed$.next({ confirmed: true });
    await Promise.resolve();
    await Promise.resolve();

    expect(upsertHistoryMock).toHaveBeenCalledTimes(1);
    expect(savedSpy).toHaveBeenCalledTimes(1);
    expect(savedSpy.mock.calls[0][0].status).toBe('completada');
  });
});
