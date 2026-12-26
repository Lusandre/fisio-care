import type { ClinicalTestResult } from '../../models/clinical-tests.models';

export type DominantHand = 'Diestro' | 'Zurdo' | 'Ambidiestro';
export type CedulaPrefix = 'V-' | 'E-';
export type PainDepth = 'Superficial' | 'Profundo';
export type PainPhase = 'Aguda' | 'Crónica';
export type BodyView = 'anterior' | 'posterior';
export type HistoryKind = 'general' | 'hombro';
export type HistoryStatus = 'en_progreso' | 'completada';
export type AffectedShoulderSide = 'Derecho' | 'Izquierdo' | 'Bilateral';

export interface ShoulderSpecificData {
  affectedSide: AffectedShoulderSide;
  painfulArc60To120: boolean;
  scapularFindings: string[];
}

export type ExamLaterality = 'Derecha' | 'Izquierda' | 'Bilateral';

export const EXAM_LATERALITY_OPTIONS: readonly {
  value: ExamLaterality;
  shortLabel: string;
  label: string;
}[] = [
  { value: 'Derecha', shortLabel: 'Der.', label: 'Derecha' },
  { value: 'Izquierda', shortLabel: 'Izq.', label: 'Izquierda' },
  { value: 'Bilateral', shortLabel: 'Bilat.', label: 'Bilateral' },
];

export interface AmaMeasurement {
  joint: string;
  laterality?: ExamLaterality;
  activeRom: number | null;
  passiveRom: number | null;
  danielsStrength: number;
  painOnMovement: boolean;
}

export interface SpecialTestItem {
  name: string;
  laterality?: ExamLaterality;
  result: 'Positivo (+)' | 'Negativo (-)';
}

export interface InitialEvaluationRecord {
  historyKind?: HistoryKind;
  status?: HistoryStatus;
  lastCompletedStep?: number;
  shoulderData?: ShoulderSpecificData;
  historyNumber: string;
  admissionDate: string;
  fullName: string;
  cedulaPrefix: CedulaPrefix;
  cedulaNumber: string;
  isMinorWithoutId?: boolean;
  birthDate: string;
  age: number;
  dominantHand: DominantHand;
  occupation: string;
  mobilePhone: string;
  homePhone?: string;
  address: string;
  email: string;
  referredBy: string;

  medicalDiagnosis: string;
  referencedHistoryNumber?: string;
  personalHistoryTags: string[];
  personalHistoryNotes: string;
  familyHistoryTags?: string[];
  familyHistoryNotes?: string;
  previousTreatmentsTags?: string[];
  previousTreatmentsNotes?: string;
  pharmacologicalTags: string[];
  pharmacologicalNotes: string;
  anamnesis: string;

  affectedZones: string[];
  evaIntensity: number | null;
  painTypes: string[];
  painDepth: PainDepth | null;
  painPhase: PainPhase | null;
  anomalousSensations: string[];
  painBehaviorTags: string[];
  painBehaviorNotes: string;
  interruptsSleep: boolean;
  sleepNotes: string;
  aggravatingFactors: string[];
  aggravatingNotes?: string;
  mitigatingFactors: string[];
  mitigatingNotes?: string;
  functionalLimitations: string[];
  functionalLimitationsNotes?: string;

  paraclinicalTags: string[];
  paraclinicalNotes: string;
  paraclinicalDetails?: Record<string, string>;
  gaitPostureTags: string[];
  gaitPostureNotes: string;
  amaMeasurements: AmaMeasurement[];
  palpationTags?: string[];
  palpationNotes: string;
  specialTests: SpecialTestItem[];
  examResults?: ClinicalTestResult[];
  neurologicalTags: string[];
  neurologicalNotes: string;
  functionalDiagnosis: string;
  suggestedTherapies: string[];
  recommendedSessions: number | null;
}

export function getCompletedStep(record: InitialEvaluationRecord): number {
  if (record.status === 'completada') return 5;
  if (typeof record.lastCompletedStep === 'number') {
    return Math.max(0, Math.min(5, record.lastCompletedStep));
  }
  return record.status === undefined ? 5 : 1;
}

export function isStepCompleted(record: InitialEvaluationRecord, step: number): boolean {
  return getCompletedStep(record) >= step;
}

export const DIAGNOSIS_QUICK_CHIPS: readonly string[] = [
  'Lumbalgia',
  'Cervicalgia',
  'Esguince de tobillo',
  'Tendinitis manguito rotador',
  'Post-operatorio LCA',
];

export const PERSONAL_HISTORY_CHIPS: readonly string[] = [
  'Hipertensión (HTA)',
  'Diabetes',
  'Cirugías previas',
  'Fracturas previas',
  'Alergias',
  'Marcapasos / Implantes metálicos',
];

export const FAMILY_HISTORY_CHIPS: readonly string[] = [
  'Hipertensión (HTA)',
  'Diabetes',
  'Cardiopatías',
  'Enfermedades reumáticas',
  'Osteoporosis',
  'Cáncer',
  'Patologías de columna',
];

export const PREVIOUS_TREATMENTS_CHIPS: readonly string[] = [
  'Fisioterapia previa',
  'Infiltraciones',
  'Cirugía ortopédica',
  'Quiropraxia / Osteopatía',
  'Acupuntura',
  'Reposo / Inmovilización',
  'Uso de férula / órtesis',
];

export const PERSONAL_HISTORY_REQUIRES_DETAIL = new Set([
  'Alergias',
  'Cirugías previas',
  'Marcapasos / Implantes metálicos',
]);

export const PAIN_DEPTH_OPTIONS: readonly PainDepth[] = ['Superficial', 'Profundo'];
export const PAIN_PHASE_OPTIONS: readonly PainPhase[] = ['Aguda', 'Crónica'];
export const DOMINANT_HAND_OPTIONS: readonly DominantHand[] = ['Diestro', 'Zurdo', 'Ambidiestro'];
export const EVA_SCALE: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const DANIELS_GRADES: readonly number[] = [0, 1, 2, 3, 4, 5];

export const PAIN_TYPE_CHIPS: readonly string[] = [
  'Sordo',
  'Pinchazo',
  'Invalidante',
  'Quemante',
  'Pulsátil',
  'Opresivo',
];

export const ANOMALOUS_SENSATION_CHIPS: readonly string[] = [
  'Ninguna',
  'Parestesia',
  'Anestesia',
  'Hipoestesia',
  'Hiperestesia',
  'Alodinia',
];

export const PAIN_BEHAVIOR_CHIPS: readonly string[] = [
  'AM (Matutino)',
  'PM (Vespertino)',
  'AM → PM (Progresivo)',
  'Constante',
];

export const AGGRAVATING_CHIPS: readonly string[] = [
  'Bipedestación',
  'Sedestación',
  'Marcha',
  'Esfuerzo físico',
];

export const MITIGATING_CHIPS: readonly string[] = ['Reposo', 'Frío', 'Calor', 'Medicación'];

export const FUNCTIONAL_LIMITATION_CHIPS: readonly string[] = [
  'Caminar',
  'Subir escaleras',
  'Levantar peso',
  'Vestirse',
  'Conducir',
  'Trabajar',
];

export interface TherapySuggestionOption {
  label: string;
  isPlus: boolean;
}

export const SUGGESTED_THERAPY_OPTIONS: readonly TherapySuggestionOption[] = [
  { label: 'Electroterapia', isPlus: false },
  { label: 'Ultrasonido', isPlus: false },
  { label: 'Termoterapia / Crioterapia', isPlus: false },
  { label: 'Ejercicio Terapéutico', isPlus: false },
  { label: 'Terapia Manual', isPlus: false },
  { label: 'Ondas de Choque', isPlus: true },
  { label: 'Tecarterapia', isPlus: true },
  { label: 'Láser de Alta Potencia', isPlus: true },
  { label: 'Kinesiotape', isPlus: false },
];

export const SHOULDER_BATTERY_TEST_SET = new Set<string>([
  'Arco Doloroso',
  'Impingement Neer',
  'Hawkins-Kennedy',
  'Yocum',
  'Supraespinoso',
  'Jobe',
  'Brazo Caído',
  'Infraespinoso',
  'Patte',
  'RE Contra resistencia',
  'SUBE',
  'Sig. Napoleón',
  'Gerber / Lift-off',
  'PLB',
  'Speed',
  'Yergason',
  'Popeye',
  'Inestabilidad Ant/Post',
  'Crank',
  'Cajón Ant/Post',
  'Test Surco Neer',
  'Recolocación de Jobe',
  'Jerk',
  'AAC',
  "O'Brien",
  'Palpación AAC',
]);

export function normalizeLegacyTherapyName(name: string): string {
  return name.replace(/\s*\(\+Plus\)$/i, '').trim();
}

const PLUS_THERAPY_SET = new Set<string>(
  SUGGESTED_THERAPY_OPTIONS.filter((t) => t.isPlus).map((t) => t.label.toLowerCase()),
);

export function isPlusTherapy(label: string): boolean {
  return PLUS_THERAPY_SET.has(normalizeLegacyTherapyName(label).toLowerCase());
}

export function formatIsoToEsDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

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
