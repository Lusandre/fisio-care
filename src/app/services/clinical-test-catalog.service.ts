import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { CLINICAL_TEST_DEFINITION_REPOSITORY } from '../core/repositories/clinical-test-definition.repository';
import {
  CLINICAL_TEST_REGIONS,
  ClinicalTestDefinition,
  ClinicalTestRegion,
  createDefaultClinicalTestDefinitions,
} from '../models/clinical-tests.models';

@Injectable({
  providedIn: 'root',
})
export class ClinicalTestCatalogService {
  private readonly auth = inject(AuthService);
  private readonly repo = inject(CLINICAL_TEST_DEFINITION_REPOSITORY, {
    optional: true,
  });

  readonly regions = CLINICAL_TEST_REGIONS;
  readonly definitions = signal<ClinicalTestDefinition[]>(
    createDefaultClinicalTestDefinitions(),
  );

  readonly activeDefinitions = computed(() =>
    this.definitions().filter((d) => d.isActive),
  );

  private hydratedFromRemote = false;

  constructor() {
    effect(() => {
      if (environment.useSupabase && this.repo && this.auth.user()) {
        if (!this.hydratedFromRemote) {
          this.hydratedFromRemote = true;
          void this.refreshFromRepository();
        }
      } else {
        this.hydratedFromRemote = false;
      }
    });
  }

  async refreshFromRepository(): Promise<void> {
    if (!this.repo) return;
    try {
      const remote = await this.repo.loadAll();
      if (remote.length > 0) {
        this.definitions.set(remote);
        return;
      }

      if (this.auth.role() === 'admin') {
        const defaults = createDefaultClinicalTestDefinitions().map((d) => ({
          testKey: d.testKey,
          region: d.region,
          category: d.category,
          label: d.label,
          kind: d.kind,
          supportsLaterality: d.supportsLaterality,
          config: d.config,
          sortOrder: d.sortOrder,
        }));
        const seeded = await this.repo.seedDefaults(defaults);
        if (seeded.length > 0) {
          this.definitions.set(seeded);
        }
      }
    } catch {
      this.hydratedFromRemote = false;
    }
  }

  getDefinitionsByRegion(region: ClinicalTestRegion): ClinicalTestDefinition[] {
    return this.activeDefinitions().filter((d) => d.region === region);
  }

  detectRegionFromZones(
    affectedZones: readonly string[],
    diagnosis = '',
  ): ClinicalTestRegion {
    const text = [...affectedZones, diagnosis]
      .join(' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (text.includes('hombro') || text.includes('manguito') || text.includes('supraespinoso') || text.includes('bicipital') || text.includes('slap')) {
      return 'hombro';
    }
    if (text.includes('rodilla') || text.includes('lca') || text.includes('menisco') || text.includes('rotul')) {
      return 'rodilla';
    }
    if (text.includes('lumbar') || text.includes('lumbalgia') || text.includes('ciatic')) {
      return 'lumbar';
    }
    if (text.includes('cervical') || text.includes('cuello')) {
      return 'cervical';
    }
    if (text.includes('cadera') || text.includes('pelvis') || text.includes('gluteo')) {
      return 'cadera';
    }
    if (text.includes('tobillo') || text.includes('pie') || text.includes('aquiles') || text.includes('fascia')) {
      return 'tobillo';
    }
    if (text.includes('codo') || text.includes('muneca') || text.includes('mano') || text.includes('carpiano') || text.includes('epicondil')) {
      return 'codo_muneca';
    }
    if (text.includes('acv') || text.includes('neuro') || text.includes('hemiparesia') || text.includes('espastic')) {
      return 'neuro';
    }
    return 'hombro';
  }
}
