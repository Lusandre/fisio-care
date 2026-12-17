import { Injectable, inject, signal } from '@angular/core';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { PATIENT_DOCUMENT_REPOSITORY } from '../core/repositories/patient-document.repository';
import {
  CreatePatientDocumentDto,
  MAX_PATIENT_DOCUMENT_BYTES,
  PatientDocument,
} from '../models/patient-document.models';

@Injectable({
  providedIn: 'root',
})
export class PatientDocumentsService {
  private readonly repository = inject(PATIENT_DOCUMENT_REPOSITORY);

  private readonly documentsByPatientSignal = signal<Record<string, PatientDocument[]>>({});
  private readonly signedUrlsSignal = signal<Record<string, string>>({});
  private readonly loadingPatientIdSignal = signal<string | null>(null);
  private readonly uploadingSignal = signal(false);
  private readonly deletingIdSignal = signal<string | null>(null);
  private readonly errorMessageSignal = signal<string | null>(null);

  readonly documentsByPatient = this.documentsByPatientSignal.asReadonly();
  readonly signedUrls = this.signedUrlsSignal.asReadonly();
  readonly loadingPatientId = this.loadingPatientIdSignal.asReadonly();
  readonly uploading = this.uploadingSignal.asReadonly();
  readonly deletingId = this.deletingIdSignal.asReadonly();
  readonly errorMessage = this.errorMessageSignal.asReadonly();

  getDocumentsForPatient(patientId: string): PatientDocument[] {
    return this.documentsByPatientSignal()[patientId] ?? [];
  }

  getCachedSignedUrl(storagePath: string): string | null {
    return this.signedUrlsSignal()[storagePath] ?? null;
  }

  async loadForPatient(patientId: string): Promise<void> {
    if (!patientId) return;
    this.loadingPatientIdSignal.set(patientId);
    this.errorMessageSignal.set(null);

    try {
      const docs = await this.repository.listByPatient(patientId);
      this.documentsByPatientSignal.update((prev) => ({
        ...prev,
        [patientId]: docs,
      }));
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudieron cargar los documentos adjuntos.'),
      );
    } finally {
      this.loadingPatientIdSignal.set(null);
    }
  }

  async uploadDocument(
    dto: CreatePatientDocumentDto,
    fileBlob: Blob,
  ): Promise<PatientDocument | null> {
    if (fileBlob.size > MAX_PATIENT_DOCUMENT_BYTES) {
      this.errorMessageSignal.set('El archivo procesado supera el límite máximo de 1.5 MB.');
      return null;
    }

    this.uploadingSignal.set(true);
    this.errorMessageSignal.set(null);

    try {
      const created = await this.repository.uploadDocument(dto, fileBlob);
      this.documentsByPatientSignal.update((prev) => ({
        ...prev,
        [dto.patientId]: [created, ...(prev[dto.patientId] ?? [])],
      }));
      return created;
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudo subir el documento a Supabase Storage.'),
      );
      return null;
    } finally {
      this.uploadingSignal.set(false);
    }
  }

  async resolveSignedUrl(storagePath: string): Promise<string | null> {
    const cached = this.signedUrlsSignal()[storagePath];
    if (cached) return cached;

    try {
      const url = await this.repository.getSignedUrl(storagePath, 3600);
      this.signedUrlsSignal.update((prev) => ({ ...prev, [storagePath]: url }));
      return url;
    } catch {
      return null;
    }
  }

  async deleteDocument(doc: PatientDocument): Promise<boolean> {
    this.deletingIdSignal.set(doc.id);
    this.errorMessageSignal.set(null);

    try {
      await this.repository.deleteDocument(doc);
      this.documentsByPatientSignal.update((prev) => ({
        ...prev,
        [doc.patientId]: (prev[doc.patientId] ?? []).filter((d) => d.id !== doc.id),
      }));
      return true;
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudo eliminar el documento.'),
      );
      return false;
    } finally {
      this.deletingIdSignal.set(null);
    }
  }

  private async prefetchSignedUrls(docs: PatientDocument[]): Promise<void> {
    const missing = docs.filter((d) => !this.signedUrlsSignal()[d.storagePath]);
    if (missing.length === 0) return;

    const entries = await Promise.all(
      missing.map(async (doc) => {
        try {
          const url = await this.repository.getSignedUrl(doc.storagePath, 3600);
          return [doc.storagePath, url] as const;
        } catch {
          return null;
        }
      }),
    );

    const valid = entries.filter((e): e is readonly [string, string] => e !== null);
    if (valid.length === 0) return;

    this.signedUrlsSignal.update((prev) => {
      const next = { ...prev };
      for (const [path, url] of valid) {
        next[path] = url;
      }
      return next;
    });
  }
}
