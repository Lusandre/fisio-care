import { Injectable, inject } from '@angular/core';
import {
  ClinicalTestDefinition,
  ClinicalTestDefinitionConfig,
  ClinicalTestKind,
  ClinicalTestRegion,
} from '../../../models/clinical-tests.models';
import {
  ClinicalTestDefinitionRepository,
  CreateClinicalTestDefinitionDto,
} from '../clinical-test-definition.repository';
import { SupabaseClientService } from './supabase-client.service';

@Injectable({
  providedIn: 'root',
})
export class SupabaseClinicalTestDefinitionRepository
  implements ClinicalTestDefinitionRepository
{
  private readonly supabase = inject(SupabaseClientService).client;

  async loadAll(): Promise<ClinicalTestDefinition[]> {
    const { data, error } = await this.supabase
      .from('clinical_test_definitions')
      .select(
        'id, test_key, region, category, label, kind, supports_laterality, config, sort_order, is_active',
      )
      .order('sort_order', { ascending: true })
      .order('label', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).map((row) => this.mapRow(row));
  }

  async seedDefaults(
    items: CreateClinicalTestDefinitionDto[],
  ): Promise<ClinicalTestDefinition[]> {
    if (items.length === 0) return [];

    const rows = items.map((item) => ({
      test_key: item.testKey,
      region: item.region,
      category: item.category,
      label: item.label,
      kind: item.kind,
      supports_laterality: item.supportsLaterality,
      config: item.config,
      sort_order: item.sortOrder,
      is_active: true,
    }));

    const { error } = await this.supabase
      .from('clinical_test_definitions')
      .upsert(rows, { onConflict: 'test_key', ignoreDuplicates: true });

    if (error) {
      throw new Error(error.message);
    }

    return this.loadAll();
  }

  async createDefinition(
    dto: CreateClinicalTestDefinitionDto,
  ): Promise<ClinicalTestDefinition> {
    const { data, error } = await this.supabase
      .from('clinical_test_definitions')
      .insert({
        test_key: dto.testKey,
        region: dto.region,
        category: dto.category,
        label: dto.label,
        kind: dto.kind,
        supports_laterality: dto.supportsLaterality,
        config: dto.config,
        sort_order: dto.sortOrder,
        is_active: true,
      })
      .select(
        'id, test_key, region, category, label, kind, supports_laterality, config, sort_order, is_active',
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo guardar la definición de prueba.');
    }

    return this.mapRow(data);
  }

  private mapRow(row: Record<string, unknown>): ClinicalTestDefinition {
    return {
      id: String(row['id']),
      testKey: String(row['test_key']),
      region: row['region'] as ClinicalTestRegion,
      category: String(row['category']),
      label: String(row['label']),
      kind: row['kind'] as ClinicalTestKind,
      supportsLaterality: Boolean(row['supports_laterality']),
      config: (row['config'] as ClinicalTestDefinitionConfig) ?? {},
      sortOrder: Number(row['sort_order'] ?? 0),
      isActive: Boolean(row['is_active']),
    };
  }
}
