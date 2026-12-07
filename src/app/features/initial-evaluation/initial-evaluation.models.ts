export type DominantHand = 'Diestro' | 'Zurdo' | 'Ambidiestro';
export type CedulaPrefix = 'V-' | 'E-';
export type PainDepth = 'Superficial' | 'Profundo';
export type PainPhase = 'Aguda' | 'Crónica';
export type BodyView = 'anterior' | 'posterior';
export type HistoryKind = 'general' | 'hombro';
export type AffectedShoulderSide = 'Derecho' | 'Izquierdo' | 'Bilateral';

export interface ShoulderSpecificData {
  affectedSide: AffectedShoulderSide;
  painfulArc60To120: boolean;
  scapularFindings: string[];
}

export interface BodyZoneDefinition {
  id: string;
  label: string;
  view: BodyView;
}

export interface AmaMeasurement {
  joint: string;
  activeRom: number;
  passiveRom: number;
  danielsStrength: number;
  painOnMovement: boolean;
}

export interface SpecialTestItem {
  name: string;
  result: 'Positivo (+)' | 'Negativo (-)';
}

export interface InitialEvaluationRecord {
  historyKind?: HistoryKind;
  shoulderData?: ShoulderSpecificData;
  historyNumber: string;
  admissionDate: string;
  fullName: string;
  cedulaPrefix: CedulaPrefix;
  cedulaNumber: string;
  birthDate: string;
  age: number;
  dominantHand: DominantHand;
  occupation: string;
  mobilePhone: string;
  homePhone: string;
  address: string;
  email: string;
  referredBy: string;

  medicalDiagnosis: string;
  personalHistoryTags: string[];
  personalHistoryNotes: string;
  pharmacologicalTags: string[];
  pharmacologicalNotes: string;
  anamnesis: string;

  affectedZones: string[];
  evaIntensity: number;
  painTypes: string[];
  painDepth: PainDepth | null;
  painPhase: PainPhase | null;
  anomalousSensations: string[];
  painBehaviorTags: string[];
  painBehaviorNotes: string;
  interruptsSleep: boolean;
  sleepNotes: string;
  aggravatingFactors: string[];
  aggravatingNotes: string;
  mitigatingFactors: string[];
  mitigatingNotes: string;
  functionalLimitations: string[];
  functionalLimitationsNotes: string;

  paraclinicalTags: string[];
  paraclinicalNotes: string;
  gaitPostureTags: string[];
  gaitPostureNotes: string;
  amaMeasurements: AmaMeasurement[];
  palpationTags?: string[];
  palpationNotes: string;
  specialTests: SpecialTestItem[];
  neurologicalTags: string[];
  neurologicalNotes: string;
  functionalDiagnosis: string;
  suggestedTherapies: string[];
  recommendedSessions: number;
}

export const DIAGNOSIS_QUICK_CHIPS = [
  'Lumbalgia',
  'Cervicalgia',
  'Esguince de tobillo',
  'Tendinitis manguito rotador',
  'Post-operatorio LCA',
];

export const PERSONAL_HISTORY_CHIPS = [
  'Hipertensión (HTA)',
  'Diabetes',
  'Cirugías previas',
  'Fracturas previas',
  'Alergias',
  'Marcapasos / Implantes metálicos',
];

export const PERSONAL_HISTORY_REQUIRES_DETAIL = new Set([
  'Alergias',
  'Cirugías previas',
  'Marcapasos / Implantes metálicos',
]);

export const PHARMACOLOGICAL_CHIPS = [
  'AINEs',
  'Analgésicos',
  'Relajantes musculares',
  'Anticoagulantes',
  'Ninguno',
];

export const PAIN_TYPE_CHIPS = [
  'Sordo',
  'Pinchazo',
  'Invalidante',
  'Quemante',
  'Pulsátil',
  'Opresivo',
];

export const ANOMALOUS_SENSATION_CHIPS = [
  'Parestesia',
  'Anestesia',
  'Hipoestesia',
  'Hiperestesia',
  'Alodinia',
];

export const PAIN_BEHAVIOR_CHIPS = [
  'AM (Matutino)',
  'PM (Vespertino)',
  'AM → PM (Progresivo)',
  'Constante',
];

export const AGGRAVATING_CHIPS = [
  'Bipedestación',
  'Sedestación',
  'Marcha',
  'Esfuerzo físico',
];

export const MITIGATING_CHIPS = ['Reposo', 'Frío', 'Calor', 'Medicación'];

export const FUNCTIONAL_LIMITATION_CHIPS = [
  'Caminar',
  'Subir escaleras',
  'Levantar peso',
  'Vestirse',
  'Conducir',
  'Trabajar',
];

export const PARACLINICAL_CHIPS = ['Rx', 'RMN', 'Ecografía', 'TAC', 'EMG'];

export const GAIT_POSTURE_CHIPS = [
  'Marcha normal',
  'Marcha antálgica',
  'Claudicación',
  'Asimetría de hombros',
  'Rectificación cervical',
  'Hiperlordosis lumbar',
];

export const NEUROLOGICAL_CHIPS = [
  'Reflejos conservados',
  'Sensibilidad conservada',
  'Fuerza distal conservada',
  'Signos radiculares (+)',
];

export const SHOULDER_DIAGNOSIS_CHIPS = [
  'Tendinopatía del supraespinoso',
  'Síndrome de pinzamiento subacromial',
  'Capsulitis adhesiva (Hombro congelado)',
  'Lesión SLAP / Labrum',
  'Luxación / Inestabilidad glenohumeral',
  'Rotura parcial manguito rotador',
  'Bursitis subacromial',
];

export const SHOULDER_ZONE_CHIPS = [
  'Cara anterior (Corredera bicipital)',
  'Cara lateral (Deltoides / Subacromial)',
  'Cara posterior',
  'Articulación Acromioclavicular (AC)',
  'Escápula / Trapecio superior',
  'Irradiación a brazo / codo',
];

export const SHOULDER_AGGRAVATING_CHIPS = [
  'Elevar brazo sobre la cabeza',
  'Llevar mano detrás de la espalda',
  'Cargar peso',
  'Dormir de lado',
  'Movimientos repetitivos overhead',
];

export const SHOULDER_LIMITATION_CHIPS = [
  'Peinarse',
  'Abrocharse detrás',
  'Alcanzar estante alto',
  'Vestirse',
  'Cargar bolsas',
  'Deporte / Natación',
];

export const SHOULDER_SCAPULAR_CHIPS = [
  'Discinesia escapular',
  'Asimetría de hombros',
  'Escápula alada',
  'Crepitación subacromial',
  'Signo del surco (+)',
];

export const SHOULDER_SPECIAL_TESTS_PRESET = [
  'Test de Neer (Pinzamiento)',
  'Test de Hawkins-Kennedy (Pinzamiento)',
  'Test de Jobe / Empty Can (Supraespinoso)',
  'Test de Patte (Infraespinoso)',
  'Lift-off / Gerber (Subescapular)',
  'Test de Speed / Yergason (Bíceps)',
  'Aprensión Anterior (Inestabilidad)',
  'Cross-Body Adduction (Art. AC)',
];

export const SHOULDER_DEFAULT_MOVEMENTS = [
  'Flexión Hombro',
  'Extensión Hombro',
  'Abducción Hombro',
  'Aducción Hombro',
  'Rotación Interna Hombro',
  'Rotación Externa Hombro',
];

export interface TherapySuggestionOption {
  label: string;
  isPlus: boolean;
}

export const SUGGESTED_THERAPY_OPTIONS: TherapySuggestionOption[] = [
  { label: 'Electroterapia', isPlus: false },
  { label: 'Ultrasonido', isPlus: false },
  { label: 'Termoterapia / Crioterapia', isPlus: false },
  { label: 'Ejercicio Terapéutico', isPlus: false },
  { label: 'Terapia Manual', isPlus: false },
  { label: 'Ondas de Choque (+Plus)', isPlus: true },
  { label: 'Tecarterapia (+Plus)', isPlus: true },
  { label: 'Kinesiotape', isPlus: false },
];

export function formatCedulaThousands(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function calculateAgeFromBirthDate(birthDateIso: string, todayIso: string): number {
  if (!birthDateIso) return 0;
  const [by, bm, bd] = birthDateIso.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  if (!by || !bm || !bd || !ty || !tm || !td) return 0;
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age--;
  }
  return age;
}
