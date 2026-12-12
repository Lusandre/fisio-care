import { Injectable, inject } from '@angular/core';
import {
  BudgetDocument,
  BudgetGender,
  BudgetItem,
  CreateBudgetDto,
} from '../../../models/budget.models';
import { BudgetRepository } from '../budget.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseBudgetRepository implements BudgetRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadBudgets(): Promise<BudgetDocument[]> {
    const { data, error } = await this.supabase
      .from('budgets')
      .select('*')
      .order('issued_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => this.mapRow(row));
  }

  async createBudget(dto: CreateBudgetDto): Promise<BudgetDocument> {
    const { data, error } = await this.supabase
      .from('budgets')
      .insert({
        patient_id: dto.patientId,
        history_number: dto.historyNumber,
        city: dto.city,
        issued_date: dto.issuedDate,
        patient_name: dto.patientName,
        patient_document: dto.patientDocument,
        patient_gender: dto.patientGender,
        patient_age: dto.patientAge,
        medical_diagnosis: dto.medicalDiagnosis,
        items: dto.items,
        total_usd: dto.totalUsd,
        validity_days: dto.validityDays,
        payment_beneficiary: dto.paymentBeneficiary,
        zelle_email: dto.zelleEmail,
        extra_note: dto.extraNote,
        therapist_name: dto.therapistName,
        therapist_title: dto.therapistTitle,
        therapist_credentials: dto.therapistCredentials,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return this.mapRow(data);
  }

  async deleteBudget(id: string): Promise<void> {
    const { error } = await this.supabase.from('budgets').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  private mapRow(row: Record<string, unknown>): BudgetDocument {
    return {
      id: row['id'] as string,
      budgetCode: (row['budget_code'] as string) ?? '',
      patientId: (row['patient_id'] as string | null) ?? null,
      historyNumber: (row['history_number'] as string | null) ?? null,
      city: (row['city'] as string) ?? 'PUERTO LA CRUZ',
      issuedDate: (row['issued_date'] as string) ?? '',
      patientName: (row['patient_name'] as string) ?? '',
      patientDocument: (row['patient_document'] as string) ?? '',
      patientGender: ((row['patient_gender'] as string) ?? 'masculino') as BudgetGender,
      patientAge: Number(row['patient_age'] ?? 0),
      medicalDiagnosis: (row['medical_diagnosis'] as string) ?? '',
      items: (row['items'] as BudgetItem[]) ?? [],
      totalUsd: Number(row['total_usd'] ?? 0),
      validityDays: Number(row['validity_days'] ?? 5),
      paymentBeneficiary: (row['payment_beneficiary'] as string) ?? '',
      zelleEmail: (row['zelle_email'] as string) ?? '',
      extraNote: (row['extra_note'] as string) ?? '',
      therapistName: (row['therapist_name'] as string) ?? '',
      therapistTitle: (row['therapist_title'] as string) ?? '',
      therapistCredentials: (row['therapist_credentials'] as string) ?? '',
      createdAt: (row['created_at'] as string) ?? new Date().toISOString(),
    };
  }
}
