import { Injectable, inject } from '@angular/core';
import {
  CreatePatientDocumentDto,
  PatientDocument,
  PatientDocumentCategory,
} from '../../../models/patient-document.models';
import { PatientDocumentRepository } from '../patient-document.repository';
import { SupabaseClientService } from './supabase-client.service';

const BUCKET_NAME = 'patient-documents';

@Injectable({
  providedIn: 'root',
})
export class SupabasePatientDocumentRepository implements PatientDocumentRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async listByPatient(patientId: string): Promise<PatientDocument[]> {
    const { data, error } = await this.supabase
      .from('patient_documents')
      .select('*')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => this.mapRow(row));
  }

  async uploadDocument(dto: CreatePatientDocumentDto, fileBlob: Blob): Promise<PatientDocument> {
    const ext = dto.mimeType === 'application/pdf' ? 'pdf' : 'webp';
    const storagePath = `${dto.patientId}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await this.supabase.storage
      .from(BUCKET_NAME)
      .upload(storagePath, fileBlob, {
        contentType: dto.mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    const { data: userData } = await this.supabase.auth.getUser();
    const { data, error: insertError } = await this.supabase
      .from('patient_documents')
      .insert({
        patient_id: dto.patientId,
        history_number: dto.historyNumber,
        title: dto.title.trim(),
        category: dto.category,
        storage_path: storagePath,
        mime_type: dto.mimeType,
        file_size_bytes: fileBlob.size,
        original_width: dto.originalWidth ?? null,
        original_height: dto.originalHeight ?? null,
        processed_width: dto.processedWidth ?? null,
        processed_height: dto.processedHeight ?? null,
        uploaded_by: userData.user?.id ?? null,
      })
      .select('*')
      .single();

    if (insertError) {
      await this.supabase.storage.from(BUCKET_NAME).remove([storagePath]);
      throw new Error(insertError.message);
    }

    return this.mapRow(data);
  }

  async getSignedUrl(storagePath: string, expiresInSeconds = 3600): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(storagePath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message ?? 'No se pudo generar el enlace del documento.');
    }

    return data.signedUrl;
  }

  async deleteDocument(doc: PatientDocument): Promise<void> {
    const { error: storageError } = await this.supabase.storage
      .from(BUCKET_NAME)
      .remove([doc.storagePath]);

    if (storageError) {
      throw new Error(storageError.message);
    }

    const { error: dbError } = await this.supabase
      .from('patient_documents')
      .delete()
      .eq('id', doc.id);

    if (dbError) {
      throw new Error(dbError.message);
    }
  }

  private mapRow(row: Record<string, unknown>): PatientDocument {
    return {
      id: row['id'] as string,
      patientId: row['patient_id'] as string,
      historyNumber: (row['history_number'] as string | null) ?? null,
      title: (row['title'] as string) ?? 'Documento',
      category: ((row['category'] as string) ?? 'otro') as PatientDocumentCategory,
      storagePath: row['storage_path'] as string,
      mimeType: (row['mime_type'] as string) ?? 'image/webp',
      fileSizeBytes: Number(row['file_size_bytes'] ?? 0),
      originalWidth:
        row['original_width'] !== null && row['original_width'] !== undefined
          ? Number(row['original_width'])
          : null,
      originalHeight:
        row['original_height'] !== null && row['original_height'] !== undefined
          ? Number(row['original_height'])
          : null,
      processedWidth:
        row['processed_width'] !== null && row['processed_width'] !== undefined
          ? Number(row['processed_width'])
          : null,
      processedHeight:
        row['processed_height'] !== null && row['processed_height'] !== undefined
          ? Number(row['processed_height'])
          : null,
      createdAt: (row['created_at'] as string) ?? new Date().toISOString(),
    };
  }
}
