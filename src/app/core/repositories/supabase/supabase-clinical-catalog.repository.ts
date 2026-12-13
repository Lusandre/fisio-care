import { Injectable, inject } from '@angular/core';
import type {
  ClinicalCatalogCategory,
  ClinicalCatalogItem,
} from '../../../services/clinical-catalog.service';
import {
  ClinicalCatalogRepository,
  CreateClinicalCatalogDto,
  UpdateClinicalCatalogDto,
} from '../clinical-catalog.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseClinicalCatalogRepository implements ClinicalCatalogRepository {
  private readonly supabase = inject(SupabaseClientService).client;

  async loadAll(): Promise<ClinicalCatalogItem[]> {
    const { data, error } = await this.supabase
      .from('clinical_catalogs')
      .select('id, category, label, is_frequent, is_active')
      .order('is_frequent', { ascending: false })
      .order('label', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).map((row) => this.mapRow(row));
  }

  async seedDefaults(
    items: (CreateClinicalCatalogDto & { isActive: boolean })[],
  ): Promise<ClinicalCatalogItem[]> {
    if (items.length === 0) return [];

    const rows = items.map((item) => ({
      category: item.category,
      label: item.label,
      normalized_label: item.normalizedLabel,
      is_frequent: item.isFrequent,
      is_active: item.isActive,
    }));

    const { error } = await this.supabase
      .from('clinical_catalogs')
      .upsert(rows, { onConflict: 'category,normalized_label', ignoreDuplicates: true });

    if (error) {
      throw new Error(error.message);
    }

    return this.loadAll();
  }

  async createItem(dto: CreateClinicalCatalogDto): Promise<ClinicalCatalogItem> {
    const { data, error } = await this.supabase
      .from('clinical_catalogs')
      .insert({
        category: dto.category,
        label: dto.label,
        normalized_label: dto.normalizedLabel,
        is_frequent: dto.isFrequent,
        is_active: true,
      })
      .select('id, category, label, is_frequent, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo guardar el término en el catálogo.');
    }

    return this.mapRow(data);
  }

  async updateItem(
    id: string,
    patch: UpdateClinicalCatalogDto,
  ): Promise<ClinicalCatalogItem> {
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.label !== undefined) payload['label'] = patch.label;
    if (patch.normalizedLabel !== undefined) {
      payload['normalized_label'] = patch.normalizedLabel;
    }
    if (patch.isFrequent !== undefined) payload['is_frequent'] = patch.isFrequent;
    if (patch.isActive !== undefined) payload['is_active'] = patch.isActive;

    const { data, error } = await this.supabase
      .from('clinical_catalogs')
      .update(payload)
      .eq('id', id)
      .select('id, category, label, is_frequent, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar el término del catálogo.');
    }

    return this.mapRow(data);
  }

  private mapRow(row: Record<string, unknown>): ClinicalCatalogItem {
    return {
      id: String(row['id']),
      category: row['category'] as ClinicalCatalogCategory,
      label: String(row['label']),
      isFrequent: Boolean(row['is_frequent']),
      isActive: Boolean(row['is_active']),
    };
  }
}
