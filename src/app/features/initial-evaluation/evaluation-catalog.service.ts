import { Injectable, effect, signal } from '@angular/core';
import {
  AGGRAVATING_CHIPS,
  DIAGNOSIS_QUICK_CHIPS,
  FUNCTIONAL_LIMITATION_CHIPS,
  MITIGATING_CHIPS,
  PERSONAL_HISTORY_CHIPS,
} from './initial-evaluation.models';

const CATALOG_STORAGE_KEY = 'fisio_eval_catalogs_v1';

interface PersistedCatalogs {
  diagnoses: string[];
  amaMovements: string[];
  specialTests: string[];
  referringDoctors: string[];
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
  'Test de Neer',
  'Test de Hawkins-Kennedy',
  'Test de Jobe',
  'Test de Patte',
  'Test de Gerber / Lift-off',
  'Test de Speed',
  'Test de Yergason',
  'Test de O\'Brien',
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

const PARACLINICAL_FREQUENT = ['RX', 'RMN', 'Ecografía', 'TAC', 'Electromiografía'];

const INITIAL_PARACLINICAL_CATALOG = [
  ...PARACLINICAL_FREQUENT,
  'Ecografía musculoesquelética',
  'Artro-RMN',
  'Densitometría ósea',
  'Gammagrafía ósea',
  'Estudio de conducción nerviosa',
  'Doppler venoso / arterial',
  'Perfil reumático / Laboratorio',
  'Informe traumatológico',
  'Informe quirúrgico / Protocolo operatorio',
];

const GAIT_POSTURE_FREQUENT = [
  'Marcha antálgica',
  'Antepulsión de hombros',
  'Escoliosis',
  'Rectificación cervical',
  'Hipercifosis',
];

const INITIAL_GAIT_POSTURE_CATALOG = [
  ...GAIT_POSTURE_FREQUENT,
  'Marcha normal',
  'Claudicación',
  'Marcha en Trendelenburg',
  'Marcha espástica / en segador',
  'Marcha con bastón / muletas',
  'Asimetría de hombros',
  'Cabeza adelantada (Forward Head)',
  'Hiperlordosis lumbar',
  'Rectificación lumbar',
  'Basculación pélvica',
  'Discinesia escapular',
  'Escápula alada',
  'Genu valgo',
  'Genu varo',
  'Genu recurvatum',
  'Pie plano',
  'Pie cavo',
];

const PALPATION_FREQUENT = [
  'Contractura muscular',
  'Puntos gatillo',
  'Edema / Inflamación',
  'Dolor puntual',
  'Aumento de temperatura',
];

const INITIAL_PALPATION_CATALOG = [
  ...PALPATION_FREQUENT,
  'Banda tensa miofascial',
  'Hipertonía muscular',
  'Hipotonía / Atrofia muscular',
  'Derrame articular',
  'Crepitación articular',
  'Dolor en inserción tendinosa',
  'Dolor en interlínea articular',
  'Dolor en troquíter / corredera bicipital',
  'Dolor en apófisis espinosas',
  'Dolor paravertebral',
  'Cicatriz adherida / fibrosis',
  'Hematoma / Equimosis',
  'Nódulo fibroso',
];

const NEUROLOGICAL_FREQUENT = [
  'ROT conservados',
  'ROT alterados',
  'Déficit sensitivo',
  'Déficit motor',
  'Lasègue',
  'Spurling',
];

const INITIAL_NEUROLOGICAL_CATALOG = [
  ...NEUROLOGICAL_FREQUENT,
  'Sensibilidad conservada',
  'Fuerza distal conservada',
  'Hiporreflexia',
  'Hiperreflexia',
  'Arreflexia',
  'Signo de Babinski (+)',
  'Clonus (+)',
  'Test de Bragard (+)',
  'Test de Slump (+)',
  'Signo de Tinel (+)',
  'Test de Phalen (+)',
  'Alteración de dermatomas',
  'Alteración de miotomas',
  'Alteración propioceptiva / Equilibrio',
];

const INITIAL_REFERRING_DOCTORS = [
  'Dr. Luis Herrera (Traumatología)',
  'Dra. Carmen Silva (Fisiatría)',
  'Dr. Andrés Morales (Neurocirugía)',
  'Particular',
];

const PERSONAL_HISTORY_FREQUENT = [...PERSONAL_HISTORY_CHIPS];

const INITIAL_PERSONAL_HISTORY_CATALOG = [
  ...PERSONAL_HISTORY_CHIPS,
  'Hipotiroidismo',
  'Hipertiroidismo',
  'Asma bronquial',
  'EPOC',
  'Artritis reumatoide',
  'Artrosis / Osteoartritis',
  'Osteoporosis / Osteopenia',
  'Hernia discal previa',
  'Escoliosis',
  'Espondilolistesis',
  'Fibromialgia',
  'Gota / Hiperuricemia',
  'Cardiopatía isquémica',
  'Arritmia cardíaca',
  'Insuficiencia venosa crónica',
  'Trombosis venosa profunda previa',
  'ACV / Ictus previo',
  'Epilepsia / Convulsiones',
  'Neuropatía periférica',
  'Enfermedad renal crónica',
  'Gastritis / Úlcera péptica',
  'Antecedente oncológico',
  'Prótesis articular (cadera / rodilla)',
  'Material de osteosíntesis',
  'Embarazo actual',
  'Tabaquismo',
  'Dislipidemia (Colesterol / Triglicéridos)',
  'Migraña crónica',
  'Trastorno de ansiedad / depresión',
  'COVID-19 prolongado',
];

const PHARMACOLOGICAL_FREQUENT = [
  'AINEs',
  'Analgésicos',
  'Relajantes musculares',
  'Anticoagulantes',
  'Corticoides',
];

const AGGRAVATING_FREQUENT = [...AGGRAVATING_CHIPS, 'Movimientos repetitivos'];

const INITIAL_AGGRAVATING_CATALOG = [
  ...AGGRAVATING_FREQUENT,
  'Subir escaleras',
  'Bajar escaleras',
  'Levantar peso',
  'Cargar bolsas / mochila',
  'Flexión de tronco',
  'Extensión lumbar',
  'Giros bruscos',
  'Elevar el brazo por encima de 90°',
  'Decúbito lateral sobre lado afectado',
  'Reposo prolongado / Rigidez matutina',
  'Sedestación prolongada (> 30 min)',
  'Bipedestación prolongada (> 15 min)',
  'Conducir prolongado',
  'Correr / Impacto',
  'Saltar',
  'Arrodillarse / Cuclillas',
  'Uso prolongado de teclado / mouse',
  'Tos / Estornudo / Maniobra de Valsalva',
  'Frío / Cambios de clima',
];

const MITIGATING_FREQUENT = [...MITIGATING_CHIPS, 'Estiramientos suaves'];

const INITIAL_MITIGATING_CATALOG = [
  ...MITIGATING_FREQUENT,
  'Crioterapia / Hielo local',
  'Termoterapia / Calor local',
  'Elevación del miembro',
  'Descarga articular',
  'Masaje / Liberación miofascial',
  'Cambio frecuente de postura',
  'Caminata suave',
  'Movilización articular suave',
  'Vendaje / Férula / Soporte',
  'TENS / Electroanalgesia',
  'Analgésicos',
  'AINEs',
  'Relajantes musculares',
  'Baño de agua tibia',
  'Posición antiálgica / Almohada',
];

const LIMITATION_FREQUENT = [...FUNCTIONAL_LIMITATION_CHIPS];

const INITIAL_LIMITATION_CATALOG = [
  ...LIMITATION_FREQUENT,
  'Bajar escaleras',
  'Peinarse / Lavarse la cabeza',
  'Abrocharse la ropa detrás',
  'Alcanzar objetos altos',
  'Cargar bolsas del mercado',
  'Ponerse medias o zapatos',
  'Agacharse / Recoger objetos del suelo',
  'Permanecer sentado > 30 min',
  'Permanecer de pie > 15 min',
  'Dormir sobre el lado afectado',
  'Girar el cuello al conducir',
  'Escribir o usar teclado',
  'Practicar deporte / Entrenar',
  'Labores domésticas',
  'Subir y bajar del vehículo',
  'Levantarse de la cama o silla',
];

const INITIAL_PHARMACOLOGICAL_CATALOG = [
  ...PHARMACOLOGICAL_FREQUENT,
  'Ibuprofeno',
  'Diclofenac',
  'Naproxeno',
  'Meloxicam',
  'Ketoprofeno',
  'Celecoxib',
  'Etoricoxib',
  'Paracetamol / Acetaminofén',
  'Tramadol',
  'Codeína',
  'Pregabalina',
  'Gabapentina',
  'Ciclobenzaprina',
  'Tiocolchicósido',
  'Metocarbamol',
  'Tizanidina',
  'Prednisona',
  'Dexametasona',
  'Betametasona',
  'Warfarina',
  'Rivaroxabán',
  'Apixabán',
  'Ácido acetilsalicílico (AAS)',
  'Clopidogrel',
  'Losartán',
  'Enalapril',
  'Amlodipino',
  'Metformina',
  'Insulina',
  'Levotiroxina',
  'Omeprazol / Protectores gástricos',
  'Complejo B / Neurobión',
  'Calcio + Vitamina D',
  'Glucosamina / Condroitina',
  'Colágeno hidrolizado',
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
  readonly personalHistoryFrequent = () => PERSONAL_HISTORY_FREQUENT;
  readonly personalHistoryCatalog = () => INITIAL_PERSONAL_HISTORY_CATALOG;
  readonly pharmacologicalFrequent = () => PHARMACOLOGICAL_FREQUENT;
  readonly pharmacologicalCatalog = () => INITIAL_PHARMACOLOGICAL_CATALOG;
  readonly aggravatingFrequent = () => AGGRAVATING_FREQUENT;
  readonly aggravatingCatalog = () => INITIAL_AGGRAVATING_CATALOG;
  readonly mitigatingFrequent = () => MITIGATING_FREQUENT;
  readonly mitigatingCatalog = () => INITIAL_MITIGATING_CATALOG;
  readonly functionalLimitationFrequent = () => LIMITATION_FREQUENT;
  readonly functionalLimitationCatalog = () => INITIAL_LIMITATION_CATALOG;
  readonly paraclinicalFrequent = () => PARACLINICAL_FREQUENT;
  readonly paraclinicalCatalog = () => INITIAL_PARACLINICAL_CATALOG;
  readonly gaitPostureFrequent = () => GAIT_POSTURE_FREQUENT;
  readonly gaitPostureCatalog = () => INITIAL_GAIT_POSTURE_CATALOG;
  readonly palpationFrequent = () => PALPATION_FREQUENT;
  readonly palpationCatalog = () => INITIAL_PALPATION_CATALOG;
  readonly neurologicalFrequent = () => NEUROLOGICAL_FREQUENT;
  readonly neurologicalCatalog = () => INITIAL_NEUROLOGICAL_CATALOG;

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
