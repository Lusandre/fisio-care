import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreatePatientDocumentDto, PatientDocument } from '../../../models/patient-document.models';
import { SupabaseClientService } from './supabase-client.service';
import { SupabasePatientDocumentRepository } from './supabase-patient-document.repository';

interface QueryResult<T = unknown> {
  data?: T;
  error?: { message: string } | null;
}

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  then: (
    onFulfilled: (value: QueryResult) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
}

function createQueryBuilder(result: QueryResult): MockQueryBuilder {
  const resolved: QueryResult = {
    data: result.data ?? null,
    error: result.error ?? null,
  };
  const builder: MockQueryBuilder = {
    select: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    single: vi.fn().mockResolvedValue(resolved),
    then: (onFulfilled, onRejected) => Promise.resolve(resolved).then(onFulfilled, onRejected),
  };

  for (const method of ['select', 'insert', 'delete', 'eq', 'order'] as const) {
    builder[method].mockReturnValue(builder);
  }
  return builder;
}

describe('SupabasePatientDocumentRepository', () => {
  let repository: SupabasePatientDocumentRepository;
  let fromMock: ReturnType<typeof vi.fn>;
  let getUserMock: ReturnType<typeof vi.fn>;
  let storageUploadMock: ReturnType<typeof vi.fn>;
  let storageRemoveMock: ReturnType<typeof vi.fn>;
  let storageCreateSignedUrlMock: ReturnType<typeof vi.fn>;
  let storageFromMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fromMock = vi.fn();
    getUserMock = vi.fn().mockResolvedValue({ data: { user: { id: 'staff-1' } } });
    storageUploadMock = vi.fn().mockResolvedValue({ data: { path: 'ok' }, error: null });
    storageRemoveMock = vi.fn().mockResolvedValue({ data: [], error: null });
    storageCreateSignedUrlMock = vi.fn().mockResolvedValue({
      data: { signedUrl: 'https://storage.example/signed-url' },
      error: null,
    });
    storageFromMock = vi.fn().mockReturnValue({
      upload: storageUploadMock,
      remove: storageRemoveMock,
      createSignedUrl: storageCreateSignedUrlMock,
    });

    TestBed.configureTestingModule({
      providers: [
        SupabasePatientDocumentRepository,
        {
          provide: SupabaseClientService,
          useValue: {
            client: {
              from: fromMock,
              auth: { getUser: getUserMock },
              storage: { from: storageFromMock },
            },
          },
        },
      ],
    });

    repository = TestBed.inject(SupabasePatientDocumentRepository);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('listByPatient', () => {
    it('queries patient_documents by patient_id ordered by created_at desc and maps snake_case rows', async () => {
      const builder = createQueryBuilder({
        data: [
          {
            id: 'doc-1',
            patient_id: 'pat-1',
            history_number: 'HC-001',
            title: 'Resonancia lumbar',
            category: 'estudio',
            storage_path: 'pat-1/file-1.webp',
            mime_type: 'image/webp',
            file_size_bytes: '204800',
            original_width: 1920,
            original_height: 1080,
            processed_width: 1200,
            processed_height: 675,
            created_at: '2026-12-20T15:00:00.000Z',
          },
          {
            id: 'doc-2',
            patient_id: 'pat-1',
            history_number: null,
            storage_path: 'pat-1/file-2.pdf',
            original_width: null,
            original_height: null,
            processed_width: null,
            processed_height: null,
          },
        ],
      });
      fromMock.mockReturnValue(builder);

      const docs = await repository.listByPatient('pat-1');

      expect(fromMock).toHaveBeenCalledWith('patient_documents');
      expect(builder.eq).toHaveBeenCalledWith('patient_id', 'pat-1');
      expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(docs[0]).toEqual({
        id: 'doc-1',
        patientId: 'pat-1',
        historyNumber: 'HC-001',
        title: 'Resonancia lumbar',
        category: 'estudio',
        storagePath: 'pat-1/file-1.webp',
        mimeType: 'image/webp',
        fileSizeBytes: 204800,
        originalWidth: 1920,
        originalHeight: 1080,
        processedWidth: 1200,
        processedHeight: 675,
        createdAt: '2026-12-20T15:00:00.000Z',
      });
      expect(docs[1].title).toBe('Documento');
      expect(docs[1].category).toBe('otro');
      expect(docs[1].mimeType).toBe('image/webp');
      expect(docs[1].originalWidth).toBeNull();
    });

    it('propagates listByPatient errors', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'Query failed' } }));

      await expect(repository.listByPatient('pat-1')).rejects.toThrow('Query failed');
    });
  });

  describe('uploadDocument', () => {
    it('uploads webp image to storage bucket and inserts metadata row', async () => {
      vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-1111-1111-1111-111111111111');
      const blob = new Blob(['image-bytes'], { type: 'image/webp' });
      const dto: CreatePatientDocumentDto = {
        patientId: 'pat-5',
        historyNumber: 'HC-005',
        title: '  Radiografía de hombro  ',
        category: 'estudio',
        mimeType: 'image/webp',
        originalWidth: 2000,
        originalHeight: 1500,
        processedWidth: 1200,
        processedHeight: 900,
      };

      const expectedPath = 'pat-5/11111111-1111-1111-1111-111111111111.webp';
      const insertBuilder = createQueryBuilder({
        data: {
          id: 'doc-99',
          patient_id: 'pat-5',
          history_number: 'HC-005',
          title: 'Radiografía de hombro',
          category: 'estudio',
          storage_path: expectedPath,
          mime_type: 'image/webp',
          file_size_bytes: blob.size,
          original_width: 2000,
          original_height: 1500,
          processed_width: 1200,
          processed_height: 900,
          created_at: '2026-12-21T10:00:00.000Z',
        },
      });
      fromMock.mockReturnValue(insertBuilder);

      const doc = await repository.uploadDocument(dto, blob);

      expect(storageFromMock).toHaveBeenCalledWith('patient-documents');
      expect(storageUploadMock).toHaveBeenCalledWith(expectedPath, blob, {
        contentType: 'image/webp',
        upsert: false,
      });
      expect(insertBuilder.insert).toHaveBeenCalledWith({
        patient_id: 'pat-5',
        history_number: 'HC-005',
        title: 'Radiografía de hombro',
        category: 'estudio',
        storage_path: expectedPath,
        mime_type: 'image/webp',
        file_size_bytes: blob.size,
        original_width: 2000,
        original_height: 1500,
        processed_width: 1200,
        processed_height: 900,
        uploaded_by: 'staff-1',
      });
      expect(doc.id).toBe('doc-99');
      expect(doc.storagePath).toBe(expectedPath);
    });

    it('uses .pdf extension when mimeType is application/pdf', async () => {
      vi.spyOn(crypto, 'randomUUID').mockReturnValue('22222222-2222-2222-2222-222222222222');
      const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
      const expectedPath = 'pat-5/22222222-2222-2222-2222-222222222222.pdf';

      fromMock.mockReturnValue(
        createQueryBuilder({
          data: {
            id: 'doc-pdf',
            patient_id: 'pat-5',
            history_number: null,
            title: 'Informe',
            category: 'informe',
            storage_path: expectedPath,
            mime_type: 'application/pdf',
            file_size_bytes: blob.size,
            created_at: '2026-12-21T10:00:00.000Z',
          },
        }),
      );

      await repository.uploadDocument(
        {
          patientId: 'pat-5',
          historyNumber: null,
          title: 'Informe',
          category: 'informe',
          mimeType: 'application/pdf',
        },
        blob,
      );

      expect(storageUploadMock).toHaveBeenCalledWith(expectedPath, blob, {
        contentType: 'application/pdf',
        upsert: false,
      });
    });

    it('throws on storage upload error without inserting into database', async () => {
      storageUploadMock.mockResolvedValue({ data: null, error: { message: 'Bucket full' } });
      const blob = new Blob(['abc'], { type: 'image/webp' });

      await expect(
        repository.uploadDocument(
          {
            patientId: 'pat-1',
            historyNumber: null,
            title: 'Test',
            category: 'otro',
            mimeType: 'image/webp',
          },
          blob,
        ),
      ).rejects.toThrow('Bucket full');

      expect(fromMock).not.toHaveBeenCalled();
    });

    it('removes uploaded file from storage if DB metadata insert fails', async () => {
      vi.spyOn(crypto, 'randomUUID').mockReturnValue('33333333-3333-3333-3333-333333333333');
      const blob = new Blob(['abc'], { type: 'image/webp' });
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'DB insert failed' } }));

      await expect(
        repository.uploadDocument(
          {
            patientId: 'pat-7',
            historyNumber: null,
            title: 'Test',
            category: 'otro',
            mimeType: 'image/webp',
          },
          blob,
        ),
      ).rejects.toThrow('DB insert failed');

      expect(storageRemoveMock).toHaveBeenCalledWith([
        'pat-7/33333333-3333-3333-3333-333333333333.webp',
      ]);
    });
  });

  describe('getSignedUrl', () => {
    it('returns signed URL using default 3600s expiration', async () => {
      const url = await repository.getSignedUrl('pat-1/file.webp');

      expect(storageFromMock).toHaveBeenCalledWith('patient-documents');
      expect(storageCreateSignedUrlMock).toHaveBeenCalledWith('pat-1/file.webp', 3600);
      expect(url).toBe('https://storage.example/signed-url');
    });

    it('throws fallback message when signedUrl is missing', async () => {
      storageCreateSignedUrlMock.mockResolvedValue({ data: null, error: null });

      await expect(repository.getSignedUrl('pat-1/file.webp', 600)).rejects.toThrow(
        'No se pudo generar el enlace del documento.',
      );
    });
  });

  describe('deleteDocument', () => {
    const sampleDoc: PatientDocument = {
      id: 'doc-1',
      patientId: 'pat-1',
      historyNumber: 'HC-001',
      title: 'Récipe',
      category: 'recipe',
      storagePath: 'pat-1/doc-1.webp',
      mimeType: 'image/webp',
      fileSizeBytes: 1024,
      originalWidth: 800,
      originalHeight: 600,
      processedWidth: 800,
      processedHeight: 600,
      createdAt: '2026-12-20T10:00:00.000Z',
    };

    it('removes file from storage and deletes metadata row from patient_documents', async () => {
      const deleteBuilder = createQueryBuilder({ data: null, error: null });
      fromMock.mockReturnValue(deleteBuilder);

      await repository.deleteDocument(sampleDoc);

      expect(storageRemoveMock).toHaveBeenCalledWith(['pat-1/doc-1.webp']);
      expect(fromMock).toHaveBeenCalledWith('patient_documents');
      expect(deleteBuilder.delete).toHaveBeenCalledTimes(1);
      expect(deleteBuilder.eq).toHaveBeenCalledWith('id', 'doc-1');
    });

    it('aborts before DB deletion if storage removal fails', async () => {
      storageRemoveMock.mockResolvedValue({ data: null, error: { message: 'Storage delete error' } });

      await expect(repository.deleteDocument(sampleDoc)).rejects.toThrow('Storage delete error');
      expect(fromMock).not.toHaveBeenCalled();
    });

    it('propagates DB delete error after storage removal', async () => {
      fromMock.mockReturnValue(createQueryBuilder({ error: { message: 'DB delete error' } }));

      await expect(repository.deleteDocument(sampleDoc)).rejects.toThrow('DB delete error');
    });
  });
});
