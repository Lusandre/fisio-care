import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Patient } from '../../../../models/clinic.models';
import {
  PatientAiExportDialogComponent,
  PatientAiExportDialogContext,
} from './patient-ai-export-dialog.component';

const MOCK_PATIENT: Patient = {
  id: 'p1',
  fullName: 'José Núñez',
  cedula: 'V-15.555.666',
  phone: '04141234567',
  activePackage: null,
  clinicalAssessment: {
    weightKg: 75,
    heightCm: 175,
    origin: 'Particular',
    medicalDiagnosis: 'Cervicalgia',
    mainSymptom: 'Dolor cervical',
    affectedZones: [],
    updatedAt: '2026-06-01',
  },
};

describe('PatientAiExportDialogComponent', () => {
  let fixture: ComponentFixture<PatientAiExportDialogComponent>;
  let component: PatientAiExportDialogComponent;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    const ctx: PatientAiExportDialogContext = {
      patient: MOCK_PATIENT,
      histories: [],
      evolutions: [],
      resolveTherapistName: () => 'Lcda. Ana',
      safetyAlerts: ['Hipertensión'],
      todayIso: '2026-06-15',
    };

    await TestBed.configureTestingModule({
      imports: [PatientAiExportDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientAiExportDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should create and omit sensitive IDs by default in generated text', () => {
    const internal = component as unknown as {
      omitSensitiveIds: { (): boolean; set: (v: boolean) => void };
      generatedText: () => string;
    };

    expect(component).toBeTruthy();
    expect(internal.omitSensitiveIds()).toBe(true);
    expect(internal.generatedText()).not.toContain('V-15.555.666');

    internal.omitSensitiveIds.set(false);
    expect(internal.generatedText()).toContain('V-15.555.666');
  });

  it('should copy text to clipboard and handle clipboard failures', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const internal = component as unknown as {
      copyText: () => Promise<void>;
      copied: () => boolean;
      copyError: () => string | null;
    };

    await internal.copyText();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(internal.copied()).toBe(true);

    vi.advanceTimersByTime(3000);
    expect(internal.copied()).toBe(false);

    writeText.mockRejectedValueOnce(new Error('Denied'));
    await internal.copyText();
    expect(internal.copyError()).toContain('No se pudo copiar');
  });

  it('should download txt file and close dialog', () => {
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const internal = component as unknown as {
      downloadTxt: () => void;
      close: () => void;
    };

    internal.downloadTxt();
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock');

    internal.close();
    expect(dialogRefMock.close).toHaveBeenCalledTimes(1);
  });
});
