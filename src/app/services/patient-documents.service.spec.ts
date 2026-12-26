import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PATIENT_DOCUMENT_REPOSITORY,
  PatientDocumentRepository,
} from '../core/repositories/patient-document.repository';
import {
  CreatePatientDocumentDto,
  MAX_PATIENT_DOCUMENT_BYTES,
  PatientDocument,
} from '../models/patient-document.models';
import { PatientDocumentsService } from './patient-documents.service';

function makeDoc(overrides: Partial<PatientDocument> = {}): PatientDocument {
  return {
    id: 'doc-1',
    patientId: 'pat-1',
    historyNumber: 'HIST-2026-001',
    title: 'RMN Rodilla',
    category: 'estudio',
    storagePath: 'pat-1/rmn-rodilla.webp',
    mimeType: 'image/webp',
    fileSizeBytes: 120_000,
    originalWidth: 1600,
    originalHeight: 1200,
    processedWidth: 1200,
    processedHeight: 900,
    createdAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('PatientDocumentsService', () => {
  let service: PatientDocumentsService;
  let repoMock: {
    listByPatient: ReturnType<typeof vi.fn>;
    uploadDocument: ReturnType<typeof vi.fn>;
    getSignedUrl: ReturnType<typeof vi.fn>;
    deleteDocument: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    repoMock = {
      listByPatient: vi.fn(),
      uploadDocument: vi.fn(),
      getSignedUrl: vi.fn(),
      deleteDocument: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        PatientDocumentsService,
        {
          provide: PATIENT_DOCUMENT_REPOSITORY,
          useValue: repoMock as unknown as PatientDocumentRepository,
        },
      ],
    });

    service = TestBed.inject(PatientDocumentsService);
  });

  it('loads documents for a patient and clears loading state', async () => {
    const doc = makeDoc();
    repoMock.listByPatient.mockResolvedValue([doc]);

    await service.loadForPatient('pat-1');

    expect(repoMock.listByPatient).toHaveBeenCalledWith('pat-1');
    expect(service.getDocumentsForPatient('pat-1')).toEqual([doc]);
    expect(service.loadingPatientId()).toBeNull();
    expect(service.errorMessage()).toBeNull();
  });

  it('ignores empty patientId when loading', async () => {
    await service.loadForPatient('');
    expect(repoMock.listByPatient).not.toHaveBeenCalled();
  });

  it('sets error message when loading fails', async () => {
    repoMock.listByPatient.mockRejectedValue(new Error('Storage unavailable'));

    await service.loadForPatient('pat-1');

    expect(service.loadingPatientId()).toBeNull();
    expect(service.errorMessage()).toBeTruthy();
  });

  it('rejects uploads exceeding MAX_PATIENT_DOCUMENT_BYTES without calling repository', async () => {
    const oversizedBlob = new Blob([new Uint8Array(MAX_PATIENT_DOCUMENT_BYTES + 1)], {
      type: 'image/webp',
    });
    const dto: CreatePatientDocumentDto = {
      patientId: 'pat-1',
      historyNumber: 'HIST-2026-001',
      title: 'Archivo gigante',
      category: 'estudio',
      mimeType: 'image/webp',
    };

    const result = await service.uploadDocument(dto, oversizedBlob);

    expect(result).toBeNull();
    expect(repoMock.uploadDocument).not.toHaveBeenCalled();
    expect(service.errorMessage()).toContain('1.5 MB');
  });

  it('uploads a valid document and prepends it to the patient document list', async () => {
    const existing = makeDoc({ id: 'doc-old', title: 'Anterior' });
    const created = makeDoc({ id: 'doc-new', title: 'Nuevo informe' });
    repoMock.listByPatient.mockResolvedValue([existing]);
    repoMock.uploadDocument.mockResolvedValue(created);

    await service.loadForPatient('pat-1');
    const validBlob = new Blob(['webp-data'], { type: 'image/webp' });
    const dto: CreatePatientDocumentDto = {
      patientId: 'pat-1',
      historyNumber: 'HIST-2026-001',
      title: 'Nuevo informe',
      category: 'informe',
      mimeType: 'image/webp',
    };

    const result = await service.uploadDocument(dto, validBlob);

    expect(result).toEqual(created);
    expect(service.getDocumentsForPatient('pat-1').map((d) => d.id)).toEqual([
      'doc-new',
      'doc-old',
    ]);
    expect(service.uploading()).toBe(false);
    expect(service.errorMessage()).toBeNull();
  });

  it('handles upload failure gracefully', async () => {
    repoMock.uploadDocument.mockRejectedValue(new Error('Upload error'));
    const validBlob = new Blob(['data'], { type: 'image/webp' });
    const dto: CreatePatientDocumentDto = {
      patientId: 'pat-1',
      historyNumber: null,
      title: 'Récipe',
      category: 'recipe',
      mimeType: 'image/webp',
    };

    const result = await service.uploadDocument(dto, validBlob);

    expect(result).toBeNull();
    expect(service.uploading()).toBe(false);
    expect(service.errorMessage()).toBeTruthy();
  });

  it('resolves and caches signed URLs, returning cached value on subsequent calls', async () => {
    repoMock.getSignedUrl.mockResolvedValue('https://cdn.example.com/signed-1');

    const first = await service.resolveSignedUrl('pat-1/file.webp');
    const second = await service.resolveSignedUrl('pat-1/file.webp');

    expect(first).toBe('https://cdn.example.com/signed-1');
    expect(second).toBe('https://cdn.example.com/signed-1');
    expect(service.getCachedSignedUrl('pat-1/file.webp')).toBe(
      'https://cdn.example.com/signed-1',
    );
    expect(repoMock.getSignedUrl).toHaveBeenCalledTimes(1);
    expect(repoMock.getSignedUrl).toHaveBeenCalledWith('pat-1/file.webp', 3600);
  });

  it('returns null when resolving a signed URL fails', async () => {
    repoMock.getSignedUrl.mockRejectedValue(new Error('403'));

    const url = await service.resolveSignedUrl('pat-1/missing.webp');

    expect(url).toBeNull();
    expect(service.getCachedSignedUrl('pat-1/missing.webp')).toBeNull();
  });

  it('deletes a document and removes it from the patient cache', async () => {
    const doc1 = makeDoc({ id: 'doc-1' });
    const doc2 = makeDoc({ id: 'doc-2', title: 'Otro' });
    repoMock.listByPatient.mockResolvedValue([doc1, doc2]);
    repoMock.deleteDocument.mockResolvedValue(undefined);

    await service.loadForPatient('pat-1');
    const deleted = await service.deleteDocument(doc1);

    expect(deleted).toBe(true);
    expect(repoMock.deleteDocument).toHaveBeenCalledWith(doc1);
    expect(service.getDocumentsForPatient('pat-1')).toEqual([doc2]);
    expect(service.deletingId()).toBeNull();
  });

  it('returns false and preserves list when deleting fails', async () => {
    const doc1 = makeDoc({ id: 'doc-1' });
    repoMock.listByPatient.mockResolvedValue([doc1]);
    repoMock.deleteDocument.mockRejectedValue(new Error('Permission denied'));

    await service.loadForPatient('pat-1');
    const deleted = await service.deleteDocument(doc1);

    expect(deleted).toBe(false);
    expect(service.getDocumentsForPatient('pat-1')).toEqual([doc1]);
    expect(service.deletingId()).toBeNull();
    expect(service.errorMessage()).toBeTruthy();
  });
});
