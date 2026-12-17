import { InjectionToken, inject } from '@angular/core';
import {
  ClinicalTestDefinition,
  ClinicalTestDefinitionConfig,
  ClinicalTestKind,
  ClinicalTestRegion,
} from '../../models/clinical-tests.models';
import { SupabaseClinicalTestDefinitionRepository } from './supabase/supabase-clinical-test-definition.repository';

export interface CreateClinicalTestDefinitionDto {
  testKey: string;
  region: ClinicalTestRegion;
  category: string;
  label: string;
  kind: ClinicalTestKind;
  supportsLaterality: boolean;
  config: ClinicalTestDefinitionConfig;
  sortOrder: number;
}

export interface ClinicalTestDefinitionRepository {
  loadAll(): Promise<ClinicalTestDefinition[]>;
  seedDefaults(items: CreateClinicalTestDefinitionDto[]): Promise<ClinicalTestDefinition[]>;
  createDefinition(dto: CreateClinicalTestDefinitionDto): Promise<ClinicalTestDefinition>;
}

export const CLINICAL_TEST_DEFINITION_REPOSITORY =
  new InjectionToken<ClinicalTestDefinitionRepository>(
    'CLINICAL_TEST_DEFINITION_REPOSITORY',
    {
      providedIn: 'root',
      factory: () => inject(SupabaseClinicalTestDefinitionRepository),
    },
  );
