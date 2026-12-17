import { Injectable, inject } from '@angular/core';
import {
  HistoryKind,
  HistoryStatus,
  InitialEvaluationRecord,
} from '../../../features/initial-evaluation/initial-evaluation.models';
import { MedicalHistoryRepository } from '../medical-history.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseMedicalHistoryRepository implements MedicalHistoryRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadAll(): Promise<InitialEvaluationRecord[]> {
    const { data, error } = await this.supabase
      .from('medical_histories')
      .select(
        'history_number, history_kind, status, last_completed_step, record_data, updated_at',
      )
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).map((row) => this.mapRow(row));
  }

  async upsert(record: InitialEvaluationRecord): Promise<InitialEvaluationRecord> {
    const { data: userData } = await this.supabase.auth.getUser();
    const userId = userData.user?.id ?? null;

    const status: HistoryStatus = record.status ?? 'completada';
    const lastCompletedStep = Math.min(5, Math.max(1, record.lastCompletedStep ?? 5));
    const historyKind: HistoryKind = record.historyKind ?? 'general';
    const cedulaNormalized = `${record.cedulaPrefix}${record.cedulaNumber.replace(/\D/g, '')}`
      .trim()
      .toUpperCase();

    const payloadRecord: InitialEvaluationRecord = {
      ...record,
      historyKind,
      status,
      lastCompletedStep,
    };

    const { data, error } = await this.supabase
      .from('medical_histories')
      .upsert(
        {
          history_number: record.historyNumber.trim(),
          history_kind: historyKind,
          cedula_normalized: cedulaNormalized,
          full_name: record.fullName.trim(),
          admission_date: record.admissionDate,
          status,
          last_completed_step: lastCompletedStep,
          record_data: payloadRecord,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'history_number' },
      )
      .select('history_number, history_kind, status, last_completed_step, record_data')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo guardar la historia clínica en la base de datos.');
    }

    return this.mapRow(data);
  }

  private mapRow(row: Record<string, unknown>): InitialEvaluationRecord {
    const recordData = (row['record_data'] as InitialEvaluationRecord) ?? ({} as InitialEvaluationRecord);
    return {
      ...recordData,
      historyNumber: String(row['history_number'] ?? recordData.historyNumber ?? ''),
      historyKind: (row['history_kind'] as HistoryKind) ?? recordData.historyKind ?? 'general',
      status: (row['status'] as HistoryStatus) ?? recordData.status ?? 'completada',
      lastCompletedStep: Number(row['last_completed_step'] ?? recordData.lastCompletedStep ?? 5),
    };
  }
}
