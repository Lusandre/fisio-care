import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  EvaluationSummaryDialogContext,
  EvaluationSummaryModalComponent,
} from './evaluation-summary-modal.component';
import { InitialEvaluationRecord } from './initial-evaluation.models';

function buildRecord(overrides: Partial<InitialEvaluationRecord> = {}): InitialEvaluationRecord {
  return {
    historyKind: 'general',
    status: 'completada',
    lastCompletedStep: 5,
    historyNumber: 'HIST-2026-010',
    admissionDate: '2026-06-15',
    fullName: 'Ana Pérez',
    cedulaPrefix: 'V-',
    cedulaNumber: '12.345.678',
    birthDate: '1990-05-10',
    age: 36,
    dominantHand: 'Diestro',
    occupation: 'Diseñadora',
    mobilePhone: '04141234567',
    address: 'Caracas',
    email: 'ana@test.com',
    referredBy: 'Traumatólogo',
    medicalDiagnosis: 'Tendinitis supraespinoso',
    personalHistoryTags: ['Hipertensión'],
    personalHistoryNotes: 'Controlada',
    pharmacologicalTags: ['Ninguno'],
    pharmacologicalNotes: '',
    anamnesis: 'Dolor progresivo de hombro derecho al elevar el brazo.',
    affectedZones: ['Hombro Der.'],
    evaIntensity: 7,
    painTypes: ['Punzante'],
    painDepth: 'Profundo',
    painPhase: 'Crónica',
    anomalousSensations: [],
    painBehaviorTags: ['Intermitente'],
    painBehaviorNotes: '',
    interruptsSleep: false,
    sleepNotes: '',
    aggravatingFactors: ['Elevar brazo'],
    mitigatingFactors: ['Reposo'],
    functionalLimitations: ['Vestirse'],
    paraclinicalTags: ['Resonancia'],
    paraclinicalNotes: 'Inflamación tendinosa',
    paraclinicalDetails: { Resonancia: 'Inflamación tendinosa' },
    gaitPostureTags: ['Sin alteraciones'],
    gaitPostureNotes: '',
    amaMeasurements: [],
    palpationTags: ['Sin hallazgos'],
    palpationNotes: '',
    specialTests: [],
    neurologicalTags: ['Conservadas / Sin déficit'],
    neurologicalNotes: '',
    functionalDiagnosis: 'Deficiencia de movilidad en hombro derecho.',
    suggestedTherapies: ['Terapia Manual', 'Láser de Alta Potencia'],
    recommendedSessions: 10,
    ...overrides,
  };
}

describe('EvaluationSummaryModalComponent', () => {
  let fixture: ComponentFixture<EvaluationSummaryModalComponent>;
  let component: EvaluationSummaryModalComponent;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  function setup(ctx: EvaluationSummaryDialogContext): void {
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    TestBed.configureTestingModule({
      imports: [EvaluationSummaryModalComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
      ],
    });

    fixture = TestBed.createComponent(EvaluationSummaryModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should create and expose computed getters for a complete record', () => {
    setup({ record: buildRecord(), confirmMode: true, confirmLabel: 'Guardar Historia' });
    const internal = component as unknown as {
      completedStep: number;
      isIncomplete: boolean;
      confirmMode: boolean;
      confirmLabel: string;
      hasParaclinicalDetails: boolean;
      evaBadgeClass: (eva: number) => string;
    };

    expect(component).toBeTruthy();
    expect(internal.completedStep).toBe(5);
    expect(internal.isIncomplete).toBe(false);
    expect(internal.confirmMode).toBe(true);
    expect(internal.confirmLabel).toBe('Guardar Historia');
    expect(internal.hasParaclinicalDetails).toBe(true);
    expect(internal.evaBadgeClass(8)).toContain('rose');
    expect(internal.evaBadgeClass(5)).toContain('amber');
    expect(internal.evaBadgeClass(2)).toContain('emerald');
  });

  it('should detect incomplete draft records', () => {
    setup({
      record: buildRecord({ status: 'en_progreso', lastCompletedStep: 2, paraclinicalDetails: {} }),
    });
    const internal = component as unknown as {
      isIncomplete: boolean;
      hasParaclinicalDetails: boolean;
    };
    expect(internal.isIncomplete).toBe(true);
    expect(internal.hasParaclinicalDetails).toBe(false);
  });

  it('should close dialog with confirmed true or false', () => {
    setup({ record: buildRecord(), confirmMode: true });
    const internal = component as unknown as {
      confirmSave: () => void;
      close: () => void;
    };

    internal.close();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: false });

    internal.confirmSave();
    expect(dialogRefMock.close).toHaveBeenCalledWith({ confirmed: true });
  });

  it('should copy WhatsApp summary to clipboard and reset copied flag', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    setup({ record: buildRecord() });
    const internal = component as unknown as {
      copyForWhatsApp: () => Promise<void>;
      copied: () => boolean;
      copyError: () => string | null;
    };

    await internal.copyForWhatsApp();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('HIST-2026-010');
    expect(writeText.mock.calls[0][0]).toContain('Ana Pérez');
    expect(internal.copied()).toBe(true);
    expect(internal.copyError()).toBeNull();

    vi.advanceTimersByTime(2600);
    expect(internal.copied()).toBe(false);
  });

  it('should set copyError when clipboard fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    setup({ record: buildRecord() });
    const internal = component as unknown as {
      copyForWhatsApp: () => Promise<void>;
      copyError: () => string | null;
    };

    await internal.copyForWhatsApp();
    expect(internal.copyError()).toContain('portapapeles');
  });

  it('should trigger window.print and restore document title on afterprint', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const origTitle = document.title;

    setup({ record: buildRecord({ historyKind: 'hombro' }) });
    const internal = component as unknown as { printSheet: () => void };

    internal.printSheet();
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains('printing-clinical-sheet')).toBe(true);
    expect(document.title).toContain('Historia Clinica Hombro');

    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('printing-clinical-sheet')).toBe(false);
    expect(document.title).toBe(origTitle);
  });
});
