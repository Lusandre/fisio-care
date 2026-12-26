import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PatientDocument } from '../../../../models/patient-document.models';
import { PatientDocumentsService } from '../../../../services/patient-documents.service';
import {
  PatientDocumentViewerDialogComponent,
  PatientDocumentViewerDialogContext,
} from './patient-document-viewer-dialog.component';

const MOCK_DOC: PatientDocument = {
  id: 'doc-1',
  patientId: 'p1',
  historyNumber: 'HIST-2026-001',
  title: 'Resonancia Hombro',
  category: 'estudio',
  storagePath: 'p1/res.webp',
  mimeType: 'image/webp',
  fileSizeBytes: 204800,
  originalWidth: 1200,
  originalHeight: 900,
  processedWidth: 1200,
  processedHeight: 900,
  createdAt: '2026-06-15T10:00:00Z',
};

describe('PatientDocumentViewerDialogComponent', () => {
  let fixture: ComponentFixture<PatientDocumentViewerDialogComponent>;
  let component: PatientDocumentViewerDialogComponent;
  let resolveSignedUrlMock: ReturnType<typeof vi.fn>;
  let getCachedSignedUrlMock: ReturnType<typeof vi.fn>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  beforeEach(async () => {
    resolveSignedUrlMock = vi.fn().mockResolvedValue('https://example.com/signed.webp');
    getCachedSignedUrlMock = vi.fn().mockReturnValue(null);
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    await TestBed.configureTestingModule({
      imports: [PatientDocumentViewerDialogComponent],
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { document: MOCK_DOC } satisfies PatientDocumentViewerDialogContext,
        },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: PatientDocumentsService,
          useValue: {
            getCachedSignedUrl: getCachedSignedUrlMock,
            resolveSignedUrl: resolveSignedUrlMock,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientDocumentViewerDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load signed URL on init when not cached', async () => {
    await Promise.resolve();
    const internal = component as unknown as {
      isImage: () => boolean;
      categoryLabel: () => string;
      downloadFilename: () => string;
      signedUrl: () => string | null;
    };

    expect(component).toBeTruthy();
    expect(resolveSignedUrlMock).toHaveBeenCalledWith('p1/res.webp');
    expect(internal.isImage()).toBe(true);
    expect(internal.categoryLabel()).toBe('Estudio / Imagen');
    expect(internal.downloadFilename()).toBe('Resonancia Hombro.webp');
    expect(internal.signedUrl()).toBe('https://example.com/signed.webp');
  });

  it('should handle zoom, resetView, and keyboard shortcuts', () => {
    const internal = component as unknown as {
      zoomPercent: () => 'fit' | number;
      isTransformed: () => boolean;
      setZoom: (m: 'fit' | number) => void;
      resetView: () => void;
      onKeydown: (e: KeyboardEvent) => void;
      close: () => void;
    };

    expect(internal.zoomPercent()).toBe('fit');
    expect(internal.isTransformed()).toBe(false);

    internal.onKeydown(new KeyboardEvent('keydown', { key: '+' }));
    expect(internal.zoomPercent()).toBe(100);
    expect(internal.isTransformed()).toBe(true);

    internal.onKeydown(new KeyboardEvent('keydown', { key: '+' }));
    expect(internal.zoomPercent()).toBe(150);

    internal.onKeydown(new KeyboardEvent('keydown', { key: '-' }));
    expect(internal.zoomPercent()).toBe(100);

    internal.onKeydown(new KeyboardEvent('keydown', { key: '0' }));
    expect(internal.zoomPercent()).toBe('fit');
    expect(internal.isTransformed()).toBe(false);

    internal.close();
    expect(dialogRefMock.close).toHaveBeenCalledTimes(1);
  });

  it('should set errorMessage when resolveSignedUrl returns null', async () => {
    resolveSignedUrlMock.mockResolvedValueOnce(null);
    const internal = component as unknown as {
      loadUrl: () => Promise<void>;
      errorMessage: () => string | null;
    };

    await internal.loadUrl();
    expect(internal.errorMessage()).toContain('No se pudo cargar');
  });
});
