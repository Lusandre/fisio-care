import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService, StaffRole } from '../../../../core/auth/auth.service';
import { Patient } from '../../../../models/clinic.models';
import { PatientDocument } from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import { InitialEvaluationRecord } from '../../../initial-evaluation/initial-evaluation.models';
import { PatientHistoriesTabComponent } from './patient-histories-tab.component';

const MOCK_PATIENT: Patient = {
  id: 'p1',
  fullName: 'María González',
  cedula: 'V-14.222.333',
  phone: '04141234567',
  activePackage: null,
  clinicalAssessment: {
    weightKg: 65,
    heightCm: 165,
    origin: 'Particular',
    medicalDiagnosis: '',
    mainSymptom: '',
    affectedZones: [],
    updatedAt: '2026-06-01',
  },
};

const MOCK_DOC: PatientDocument = {
  id: 'doc-1',
  patientId: 'p1',
  historyNumber: null,
  title: 'Récipe',
  category: 'recipe',
  storagePath: 'p1/doc-1.webp',
  mimeType: 'image/webp',
  fileSizeBytes: 51200,
  originalWidth: 800,
  originalHeight: 600,
  processedWidth: 800,
  processedHeight: 600,
  createdAt: '2026-06-15T10:00:00Z',
};

describe('PatientHistoriesTabComponent', () => {
  let fixture: ComponentFixture<PatientHistoriesTabComponent>;
  let component: PatientHistoriesTabComponent;
  let loadForPatientMock: ReturnType<typeof vi.fn>;
  let deleteDocumentMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;
  let roleSig: ReturnType<typeof signal<StaffRole | null>>;

  beforeEach(async () => {
    loadForPatientMock = vi.fn().mockResolvedValue(undefined);
    deleteDocumentMock = vi.fn().mockResolvedValue(true);
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: new Subject().asObservable() });
    roleSig = signal<StaffRole | null>('fisioterapeuta');

    await TestBed.configureTestingModule({
      imports: [PatientHistoriesTabComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { role: roleSig },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
        {
          provide: PatientDocumentsService,
          useValue: {
            loadingPatientId: signal<string | null>(null),
            deletingId: signal<string | null>(null),
            errorMessage: signal<string | null>(null),
            getDocumentsForPatient: vi.fn().mockReturnValue([MOCK_DOC]),
            loadForPatient: loadForPatientMock,
            deleteDocument: deleteDocumentMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientHistoriesTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('patient', MOCK_PATIENT);
    fixture.componentRef.setInput('histories', []);
    fixture.componentRef.setInput('existingHistoryNumbers', new Set(['HIST-2026-001']));
    fixture.detectChanges();
  });

  it('should create, load documents for patient, and compute permissions', () => {
    const internal = component as unknown as {
      canManageDocuments: () => boolean;
      patientDocuments: () => PatientDocument[];
      hasReferenced: (num: string) => boolean;
    };

    expect(component).toBeTruthy();
    expect(loadForPatientMock).toHaveBeenCalledWith('p1');
    expect(internal.canManageDocuments()).toBe(true);
    expect(internal.patientDocuments()).toHaveLength(1);
    expect(internal.hasReferenced('hist-2026-001')).toBe(true);
    expect(internal.hasReferenced('HIST-999')).toBe(false);

    roleSig.set('pasante');
    expect(internal.canManageDocuments()).toBe(false);
  });

  it('should toggle expanded history and expanded tests state', () => {
    const fakeHist = { historyNumber: 'HIST-2026-001' } as InitialEvaluationRecord;
    const internal = component as unknown as {
      isHistoryExpanded: (h: InitialEvaluationRecord) => boolean;
      toggleHistoryExpanded: (h: InitialEvaluationRecord) => void;
      isTestsExpanded: (num: string) => boolean;
      toggleExpandTests: (num: string) => void;
    };

    expect(internal.isHistoryExpanded(fakeHist)).toBe(false);
    internal.toggleHistoryExpanded(fakeHist);
    expect(internal.isHistoryExpanded(fakeHist)).toBe(true);

    expect(internal.isTestsExpanded('HIST-2026-001')).toBe(false);
    internal.toggleExpandTests('HIST-2026-001');
    expect(internal.isTestsExpanded('HIST-2026-001')).toBe(true);
  });

  it('should open viewer dialog and handle document deletion with feedback', async () => {
    const feedbackSpy = vi.fn();
    component.documentFeedback.subscribe(feedbackSpy);

    const internal = component as unknown as {
      openViewer: (d: PatientDocument) => void;
      requestDeleteDocument: (id: string) => void;
      confirmDeleteDocId: () => string | null;
      confirmDeleteDocument: (d: PatientDocument) => Promise<void>;
    };

    internal.openViewer(MOCK_DOC);
    expect(dialogOpenMock).toHaveBeenCalledTimes(1);

    internal.requestDeleteDocument(MOCK_DOC.id);
    expect(internal.confirmDeleteDocId()).toBe('doc-1');

    await internal.confirmDeleteDocument(MOCK_DOC);
    expect(deleteDocumentMock).toHaveBeenCalledWith(MOCK_DOC);
    expect(internal.confirmDeleteDocId()).toBeNull();
    expect(feedbackSpy).toHaveBeenCalledWith('Documento "Récipe" eliminado.');
  });
});
