import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MAX_PATIENT_DOCUMENT_BYTES,
  PatientDocument,
} from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import {
  PatientDocumentUploadDialogComponent,
  PatientDocumentUploadDialogContext,
} from './patient-document-upload-dialog.component';

describe('PatientDocumentUploadDialogComponent', () => {
  let fixture: ComponentFixture<PatientDocumentUploadDialogComponent>;
  let component: PatientDocumentUploadDialogComponent;
  let uploadDocumentMock: ReturnType<typeof vi.fn>;
  let errorMessageSig: ReturnType<typeof signal<string | null>>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    uploadDocumentMock = vi.fn();
    errorMessageSig = signal<string | null>(null);
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    const ctx: PatientDocumentUploadDialogContext = {
      patientId: 'p1',
      patientName: 'Ana Pérez',
      histories: [],
    };

    await TestBed.configureTestingModule({
      imports: [PatientDocumentUploadDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: PatientDocumentsService,
          useValue: {
            uploadDocument: uploadDocumentMock,
            errorMessage: errorMessageSig,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientDocumentUploadDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and block submit when no file is selected', async () => {
    const internal = component as unknown as {
      submit: () => Promise<void>;
      errorMessage: () => string | null;
      hasReadyPayload: () => boolean;
    };

    expect(component).toBeTruthy();
    expect(internal.hasReadyPayload()).toBe(false);

    await internal.submit();
    expect(internal.errorMessage()).toContain('Primero selecciona');
    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });

  it('should reject unsupported file types and oversized PDFs', async () => {
    const internal = component as unknown as {
      handleSelectedFile: (f: File) => Promise<void>;
      errorMessage: () => string | null;
      pdfFile: () => File | null;
    };

    const txtFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await internal.handleSelectedFile(txtFile);
    expect(internal.errorMessage()).toContain('Formato no soportado');

    const bigPdf = new File([new Uint8Array(MAX_PATIENT_DOCUMENT_BYTES + 10)], 'grande.pdf', {
      type: 'application/pdf',
    });
    await internal.handleSelectedFile(bigPdf);
    expect(internal.errorMessage()).toContain('1.5 MB');
    expect(internal.pdfFile()).toBeNull();
  });

  it('should accept valid PDF, auto-fill title, upload, and close dialog', async () => {
    const uploadedDoc: PatientDocument = {
      id: 'doc-1',
      patientId: 'p1',
      historyNumber: null,
      title: 'informe resonancia',
      category: 'recipe',
      storagePath: 'p1/doc-1.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 100,
      originalWidth: null,
      originalHeight: null,
      processedWidth: null,
      processedHeight: null,
      createdAt: '2026-06-15',
    };
    uploadDocumentMock.mockResolvedValue(uploadedDoc);

    const internal = component as unknown as {
      handleSelectedFile: (f: File) => Promise<void>;
      submit: () => Promise<void>;
      form: { controls: { title: { value: string } } };
      hasReadyPayload: () => boolean;
    };

    const validPdf = new File(['%PDF-1.4'], 'informe_resonancia.pdf', { type: 'application/pdf' });
    await internal.handleSelectedFile(validPdf);

    expect(internal.hasReadyPayload()).toBe(true);
    expect(internal.form.controls.title.value).toBe('informe resonancia');

    await internal.submit();
    expect(uploadDocumentMock).toHaveBeenCalledTimes(1);
    expect(dialogRefMock.close).toHaveBeenCalledWith({ uploaded: uploadedDoc });
  });

  it('should close dialog on cancel', () => {
    const internal = component as unknown as { cancel: () => void };
    internal.cancel();
    expect(dialogRefMock.close).toHaveBeenCalledTimes(1);
  });
});
