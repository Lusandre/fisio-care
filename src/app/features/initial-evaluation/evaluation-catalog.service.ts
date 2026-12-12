import { Injectable, effect, inject, signal } from '@angular/core';
import { ClinicalCatalogService } from '../../services/clinical-catalog.service';
import { DIAGNOSIS_QUICK_CHIPS } from './initial-evaluation.models';

const CATALOG_STORAGE_KEY = 'fisio_eval_catalogs_v1';

interface PersistedCatalogs {
  diagnoses: string[];
  amaMovements: string[];
  specialTests: string[];
}

const INITIAL_AMA_MOVEMENTS = [
  'Flexión Hombro',
  'Extensión Hombro',
  'Abducción Hombro',
  'Aducción Hombro',
  'Rotación Interna Hombro',
  'Rotación Externa Hombro',
  'Flexión Codo',
  'Extensión Codo',
  'Flexión Muñeca',
  'Extensión Muñeca',
  'Flexión Cadera',
  'Extensión Cadera',
  'Abducción Cadera',
  'Flexión Rodilla',
  'Extensión Rodilla',
  'Flexión Lumbar',
  'Extensión Lumbar',
  'Inclinación Lateral Lumbar',
  'Flexión Cervical',
  'Extensión Cervical',
  'Rotación Cervical',
  'Dorsiflexión Tobillo',
  'Flexión Plantar Tobillo',
  'Inversión Tobillo',
  'Eversión Tobillo',
];

const INITIAL_SPECIAL_TESTS = [
  'Impingement Neer',
  'Hawkins-Kennedy',
  'Jobe',
  'Patte',
  'Gerber / Lift-off',
  'Speed',
  'Yergason',
  "O'Brien",
  'Test de Lasègue',
  'Test de Bragard',
  'Test de Slump',
  'Test de Spurling',
  'Test de Lachman',
  'Test de McMurray',
  'Test de Cajón Anterior (Rodilla)',
  'Test de Cajón Anterior (Tobillo)',
  'Test de Phalen',
  'Signo de Tinel',
  'Test de Finkelstein',
  'Test de Thomas',
  'Test de Ober',
  'Test de FABER / Patrick',
];

function createInitialCatalogs(): PersistedCatalogs {
  return {
    diagnoses: [...DIAGNOSIS_QUICK_CHIPS],
    amaMovements: [...INITIAL_AMA_MOVEMENTS],
    specialTests: [...INITIAL_SPECIAL_TESTS],
  };
}

export interface ZonePresetResult {
  label: string;
  movements: string[];
  tests: string[];
}

@Injectable({
  providedIn: 'root',
})
export class EvaluationCatalogService {
  private readonly clinicalCatalogs = inject(ClinicalCatalogService);
  private readonly state = signal<PersistedCatalogs>(this.loadInitial());

  readonly diagnoses = () => this.state().diagnoses;
  readonly amaMovements = () => this.state().amaMovements;
  readonly specialTests = () => this.state().specialTests;

  readonly personalHistoryFrequent = this.clinicalCatalogs.antecedenteFrequent;
  readonly personalHistoryCatalog = this.clinicalCatalogs.antecedenteCatalog;
  readonly pharmacologicalFrequent = this.clinicalCatalogs.farmacologicoFrequent;
  readonly pharmacologicalCatalog = this.clinicalCatalogs.farmacologicoCatalog;
  readonly aggravatingFrequent = this.clinicalCatalogs.aggravatingFrequent;
  readonly aggravatingCatalog = this.clinicalCatalogs.aggravatingCatalog;
  readonly mitigatingFrequent = this.clinicalCatalogs.mitigatingFrequent;
  readonly mitigatingCatalog = this.clinicalCatalogs.mitigatingCatalog;
  readonly functionalLimitationFrequent = this.clinicalCatalogs.limitacionFrequent;
  readonly functionalLimitationCatalog = this.clinicalCatalogs.limitacionCatalog;
  readonly paraclinicalFrequent = this.clinicalCatalogs.paraclinicoFrequent;
  readonly paraclinicalCatalog = this.clinicalCatalogs.paraclinicoCatalog;
  readonly gaitPostureFrequent = this.clinicalCatalogs.marchaPosturaFrequent;
  readonly gaitPostureCatalog = this.clinicalCatalogs.marchaPosturaCatalog;
  readonly palpationFrequent = this.clinicalCatalogs.palpacionFrequent;
  readonly palpationCatalog = this.clinicalCatalogs.palpacionCatalog;
  readonly neurologicalFrequent = this.clinicalCatalogs.neurologicoFrequent;
  readonly neurologicalCatalog = this.clinicalCatalogs.neurologicoCatalog;

  constructor() {
    effect(() => {
      const snapshot = this.state();
      try {
        localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de almacenamiento
      }
    });
  }

  private loadInitial(): PersistedCatalogs {
    try {
      const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedCatalogs>;
        if (parsed && Array.isArray(parsed.diagnoses) && Array.isArray(parsed.amaMovements)) {
          return {
            diagnoses: parsed.diagnoses,
            amaMovements: parsed.amaMovements,
            specialTests: Array.isArray(parsed.specialTests)
              ? parsed.specialTests
              : [...INITIAL_SPECIAL_TESTS],
          };
        }
      }
    } catch {
      // Fallback
    }
    return createInitialCatalogs();
  }

  private appendUnique(list: string[], value: string): string[] {
    const clean = value.trim();
    if (!clean) return list;
    const exists = list.some((item) => item.toLowerCase() === clean.toLowerCase());
    return exists ? list : [...list, clean];
  }

  addDiagnosis(value: string): void {
    this.state.update((s) => ({
      ...s,
      diagnoses: this.appendUnique(s.diagnoses, value),
    }));
  }

  addAmaMovement(value: string): void {
    this.state.update((s) => ({
      ...s,
      amaMovements: this.appendUnique(s.amaMovements, value),
    }));
  }

  addSpecialTest(value: string): void {
    this.state.update((s) => ({
      ...s,
      specialTests: this.appendUnique(s.specialTests, value),
    }));
  }

  getPresetsForZones(zones: string[]): ZonePresetResult | null {
    const joined = zones.join(' ').toLowerCase();
    const movements = new Set<string>();
    const tests = new Set<string>();
    const labels: string[] = [];

    if (joined.includes('hombro')) {
      labels.push('Hombro');
      movements.add('Flexión Hombro');
      movements.add('Abducción Hombro');
      movements.add('Rotación Externa Hombro');
      // Nombres alineados con SHOULDER_TEST_CATEGORIES para evitar duplicados
      tests.add('Impingement Neer');
      tests.add('Hawkins-Kennedy');
      tests.add('Jobe');
    }
    if (joined.includes('lumbar') || joined.includes('dorsal')) {
      labels.push('Columna Lumbar');
      movements.add('Flexión Lumbar');
      movements.add('Extensión Lumbar');
      tests.add('Test de Lasègue');
      tests.add('Test de Bragard');
    }
    if (joined.includes('cervical') || joined.includes('cuello')) {
      labels.push('Cervical');
      movements.add('Flexión Cervical');
      movements.add('Rotación Cervical');
    }
    if (joined.includes('rodilla')) {
      labels.push('Rodilla');
      movements.add('Flexión Rodilla');
      movements.add('Extensión Rodilla');
      tests.add('Test de Lachman');
      tests.add('Test de McMurray');
    }
    if (joined.includes('tobillo') || joined.includes('pie')) {
      labels.push('Tobillo');
      movements.add('Dorsiflexión Tobillo');
      movements.add('Flexión Plantar Tobillo');
      tests.add('Test de Cajón Anterior (Tobillo)');
    }

    if (movements.size === 0 && tests.size === 0) return null;

    return {
      label: labels.join(' + '),
      movements: [...movements],
      tests: [...tests],
    };
  }
}
