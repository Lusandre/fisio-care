import { Injectable, effect, signal } from '@angular/core';
import { DIAGNOSIS_QUICK_CHIPS } from './initial-evaluation.models';

const CATALOG_STORAGE_KEY = 'fisio_eval_catalogs_v1';

interface PersistedCatalogs {
  diagnoses: string[];
  amaMovements: string[];
  specialTests: string[];
  referringDoctors: string[];
}

const INITIAL_AMA_MOVEMENTS = [
  'Flexión Hombro',
  'Abducción Hombro',
  'Rotación Externa Hombro',
  'Flexión Rodilla',
  'Extensión Rodilla',
  'Flexión Lumbar',
  'Extensión Lumbar',
  'Flexión Cervical',
  'Rotación Cervical',
  'Dorsiflexión Tobillo',
  'Flexión Plantar Tobillo',
];

const INITIAL_SPECIAL_TESTS = [
  'Test de Neer',
  'Test de Hawkins',
  'Test de Jobe',
  'Test de Lasègue',
  'Test de Bragard',
  'Test de Lachman',
  'Test de McMurray',
  'Test de Cajón Anterior',
  'Test de Phalen',
];

const INITIAL_REFERRING_DOCTORS = [
  'Dr. Luis Herrera (Traumatología)',
  'Dra. Carmen Silva (Fisiatría)',
  'Dr. Andrés Morales (Neurocirugía)',
  'Particular',
];

function createInitialCatalogs(): PersistedCatalogs {
  return {
    diagnoses: [...DIAGNOSIS_QUICK_CHIPS],
    amaMovements: [...INITIAL_AMA_MOVEMENTS],
    specialTests: [...INITIAL_SPECIAL_TESTS],
    referringDoctors: [...INITIAL_REFERRING_DOCTORS],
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
  private readonly state = signal<PersistedCatalogs>(this.loadInitial());

  readonly diagnoses = () => this.state().diagnoses;
  readonly amaMovements = () => this.state().amaMovements;
  readonly specialTests = () => this.state().specialTests;
  readonly referringDoctors = () => this.state().referringDoctors;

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
        const parsed = JSON.parse(raw) as PersistedCatalogs;
        if (parsed && Array.isArray(parsed.diagnoses) && Array.isArray(parsed.amaMovements)) {
          return parsed;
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

  hasDiagnosis(value: string): boolean {
    const clean = value.trim().toLowerCase();
    if (!clean) return true;
    return this.state().diagnoses.some((d) => d.toLowerCase() === clean);
  }

  hasAmaMovement(value: string): boolean {
    const clean = value.trim().toLowerCase();
    if (!clean) return true;
    return this.state().amaMovements.some((m) => m.toLowerCase() === clean);
  }

  hasSpecialTest(value: string): boolean {
    const clean = value.trim().toLowerCase();
    if (!clean) return true;
    return this.state().specialTests.some((t) => t.toLowerCase() === clean);
  }

  hasReferringDoctor(value: string): boolean {
    const clean = value.trim().toLowerCase();
    if (!clean) return true;
    return this.state().referringDoctors.some((r) => r.toLowerCase() === clean);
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

  addReferringDoctor(value: string): void {
    this.state.update((s) => ({
      ...s,
      referringDoctors: this.appendUnique(s.referringDoctors, value),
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
      tests.add('Test de Neer');
      tests.add('Test de Hawkins');
      tests.add('Test de Jobe');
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
      tests.add('Test de Cajón Anterior');
    }

    if (movements.size === 0 && tests.size === 0) return null;

    return {
      label: labels.join(' + '),
      movements: [...movements],
      tests: [...tests],
    };
  }
}
