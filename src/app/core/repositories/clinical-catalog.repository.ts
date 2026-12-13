import { InjectionToken, inject } from '@angular/core';
import type {
  ClinicalCatalogCategory,
  ClinicalCatalogItem,
} from '../../services/clinical-catalog.service';
import { SupabaseClinicalCatalogRepository } from './supabase/supabase-clinical-catalog.repository';

export interface CreateClinicalCatalogDto {
  category: ClinicalCatalogCategory;
  label: string;
  normalizedLabel: string;
  isFrequent: boolean;
}

export interface UpdateClinicalCatalogDto {
  label?: string;
  normalizedLabel?: string;
  isFrequent?: boolean;
  isActive?: boolean;
}

export interface ClinicalCatalogRepository {
  loadAll(): Promise<ClinicalCatalogItem[]>;
  seedDefaults(
    items: (CreateClinicalCatalogDto & { isActive: boolean })[],
  ): Promise<ClinicalCatalogItem[]>;
  createItem(dto: CreateClinicalCatalogDto): Promise<ClinicalCatalogItem>;
  updateItem(id: string, patch: UpdateClinicalCatalogDto): Promise<ClinicalCatalogItem>;
}

export const CLINICAL_CATALOG_REPOSITORY = new InjectionToken<ClinicalCatalogRepository>(
  'CLINICAL_CATALOG_REPOSITORY',
  {
    providedIn: 'root',
    factory: () => inject(SupabaseClinicalCatalogRepository),
  },
);
