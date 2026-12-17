import { ExamLaterality } from '../features/initial-evaluation/initial-evaluation.models';

export type ClinicalTestRegion =
  | 'hombro'
  | 'rodilla'
  | 'lumbar'
  | 'cervical'
  | 'cadera'
  | 'tobillo'
  | 'codo_muneca'
  | 'neuro'
  | 'funcional';

export type ClinicalTestKind = 'binary' | 'scale' | 'bilateral' | 'metric';

export interface ClinicalTestRegionMeta {
  id: ClinicalTestRegion;
  label: string;
}

export const CLINICAL_TEST_REGIONS: readonly ClinicalTestRegionMeta[] = [
  { id: 'hombro', label: 'Hombro' },
  { id: 'rodilla', label: 'Rodilla' },
  { id: 'lumbar', label: 'Lumbar' },
  { id: 'cervical', label: 'Cervical' },
  { id: 'cadera', label: 'Cadera' },
  { id: 'tobillo', label: 'Tobillo / Pie' },
  { id: 'codo_muneca', label: 'Codo / Muñeca' },
  { id: 'neuro', label: 'Neurológico' },
  { id: 'funcional', label: 'Funcional / Escalas' },
];

export interface ClinicalTestDefinitionConfig {
  options?: string[];
  unit?: string;
  placeholder?: string;
}

export interface ClinicalTestDefinition {
  id: string;
  testKey: string;
  region: ClinicalTestRegion;
  category: string;
  label: string;
  kind: ClinicalTestKind;
  supportsLaterality: boolean;
  config: ClinicalTestDefinitionConfig;
  sortOrder: number;
  isActive: boolean;
}

interface ClinicalTestResultBase {
  testKey: string;
  label: string;
  region: ClinicalTestRegion;
  category: string;
  laterality?: ExamLaterality;
}

export type BinaryClinicalTestValue = 'Positivo (+)' | 'Negativo (-)';

export interface BinaryClinicalTestResult extends ClinicalTestResultBase {
  kind: 'binary';
  value?: BinaryClinicalTestValue;
  leftValue?: BinaryClinicalTestValue;
  rightValue?: BinaryClinicalTestValue;
}

export interface ScaleClinicalTestResult extends ClinicalTestResultBase {
  kind: 'scale';
  value?: string;
  leftValue?: string;
  rightValue?: string;
  unit?: string;
}

export interface BilateralClinicalTestResult extends ClinicalTestResultBase {
  kind: 'bilateral';
  leftValue: number | null;
  rightValue: number | null;
  unit: string;
}

export interface MetricClinicalTestResult extends ClinicalTestResultBase {
  kind: 'metric';
  value: number | null;
  unit: string;
  notes?: string;
}

export type ClinicalTestResult =
  | BinaryClinicalTestResult
  | ScaleClinicalTestResult
  | BilateralClinicalTestResult
  | MetricClinicalTestResult;

export function deriveLateralityFromSides(
  hasLeft: boolean,
  hasRight: boolean,
): ExamLaterality | undefined {
  if (hasLeft && hasRight) return 'Bilateral';
  if (hasLeft) return 'Izquierda';
  if (hasRight) return 'Derecha';
  return undefined;
}

function formatBinarySymbol(val: BinaryClinicalTestValue): string {
  return val === 'Positivo (+)' ? '(+)' : '(−)';
}

export function formatClinicalTestResultSummary(res: ClinicalTestResult): string {
  switch (res.kind) {
    case 'binary': {
      if (res.leftValue || res.rightValue) {
        const parts: string[] = [];
        if (res.leftValue) parts.push(`Izq ${formatBinarySymbol(res.leftValue)}`);
        if (res.rightValue) parts.push(`Der ${formatBinarySymbol(res.rightValue)}`);
        return parts.join(' · ');
      }
      return res.value ?? '—';
    }
    case 'scale': {
      const unitSuffix = res.unit ? ` ${res.unit}` : '';
      if (res.leftValue || res.rightValue) {
        const parts: string[] = [];
        if (res.leftValue) parts.push(`Izq: ${res.leftValue}${unitSuffix}`);
        if (res.rightValue) parts.push(`Der: ${res.rightValue}${unitSuffix}`);
        return parts.join(' · ');
      }
      if (!res.value) return '—';
      return `${res.value}${unitSuffix}`;
    }
    case 'bilateral': {
      const left = res.leftValue !== null ? `Izq ${res.leftValue}` : 'Izq —';
      const right = res.rightValue !== null ? `Der ${res.rightValue}` : 'Der —';
      const diff =
        res.leftValue !== null && res.rightValue !== null
          ? ` (Δ ${Math.abs(res.rightValue - res.leftValue).toFixed(1)} ${res.unit})`
          : '';
      return `${left} / ${right} ${res.unit}${diff}`;
    }
    case 'metric': {
      const val = res.value !== null ? `${res.value} ${res.unit}` : '—';
      return res.notes ? `${val} (${res.notes})` : val;
    }
  }
}

export function createDefaultClinicalTestDefinitions(): ClinicalTestDefinition[] {
  const rows: Omit<ClinicalTestDefinition, 'id' | 'sortOrder' | 'isActive'>[] = [
    // --- HOMBRO ---
    ...['Arco Doloroso', 'Impingement Neer', 'Hawkins-Kennedy', 'Yocum'].map((label, i) => ({
      testKey: `hombro_subacromial_${i + 1}`,
      region: 'hombro' as const,
      category: 'Espacio Subacromial',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...['Supraespinoso', 'Jobe', 'Brazo Caído'].map((label, i) => ({
      testKey: `hombro_supra_${i + 1}`,
      region: 'hombro' as const,
      category: 'Supraespinoso',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...['Infraespinoso', 'Patte', 'RE Contra resistencia'].map((label, i) => ({
      testKey: `hombro_infra_${i + 1}`,
      region: 'hombro' as const,
      category: 'Infraespinoso',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...['SUBE', 'Sig. Napoleón', 'Gerber / Lift-off'].map((label, i) => ({
      testKey: `hombro_subesc_${i + 1}`,
      region: 'hombro' as const,
      category: 'Subescapular',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...['PLB', 'Speed', 'Yergason', 'Popeye'].map((label, i) => ({
      testKey: `hombro_plb_${i + 1}`,
      region: 'hombro' as const,
      category: 'PLB (Bíceps)',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...[
      'Inestabilidad Ant/Post',
      'Crank',
      'Cajón Ant/Post',
      'Test Surco Neer',
      'Recolocación de Jobe',
      'Jerk',
    ].map((label, i) => ({
      testKey: `hombro_inestab_${i + 1}`,
      region: 'hombro' as const,
      category: 'Inestabilidad',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),
    ...['AAC', "O'Brien", 'Palpación AAC'].map((label, i) => ({
      testKey: `hombro_aac_${i + 1}`,
      region: 'hombro' as const,
      category: 'AAC',
      label,
      kind: 'binary' as const,
      supportsLaterality: true,
      config: {},
    })),

    // --- RODILLA ---
    ...['Lachman', 'Cajón Anterior', 'Cajón Posterior', 'Bostezo Medial (Valgo)', 'Bostezo Lateral (Varo)'].map(
      (label, i) => ({
        testKey: `rodilla_lig_${i + 1}`,
        region: 'rodilla' as const,
        category: 'Estabilidad Ligamentosa',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),
    ...['McMurray', 'Apley (Compresión)', 'Cepillo Rotuliano', 'Signo del Témpano'].map(
      (label, i) => ({
        testKey: `rodilla_men_${i + 1}`,
        region: 'rodilla' as const,
        category: 'Meniscos y Rótula',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),
    {
      testKey: 'rodilla_perimetria_muslo',
      region: 'rodilla',
      category: 'Perimetría Comparativa',
      label: 'Perimetría muslo (+10 cm rótula)',
      kind: 'bilateral',
      supportsLaterality: false,
      config: { unit: 'cm' },
    },
    {
      testKey: 'rodilla_contorno_edema',
      region: 'rodilla',
      category: 'Perimetría Comparativa',
      label: 'Contorno rotuliano (edema)',
      kind: 'bilateral',
      supportsLaterality: false,
      config: { unit: 'cm' },
    },

    // --- LUMBAR ---
    ...['Lasègue (SLR)', 'Bragard', 'Slump Test', 'Kemp (Compresión facetaria)'].map(
      (label, i) => ({
        testKey: `lumbar_radic_${i + 1}`,
        region: 'lumbar' as const,
        category: 'Tensión Neural / Facetaria',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),
    {
      testKey: 'lumbar_schober',
      region: 'lumbar',
      category: 'Movilidad Lumbar',
      label: 'Test de Schober (excursión)',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: 'cm', placeholder: 'Ej. 4.5' },
    },
    {
      testKey: 'lumbar_dedos_suelo',
      region: 'lumbar',
      category: 'Movilidad Lumbar',
      label: 'Distancia dedos–suelo',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: 'cm', placeholder: 'Ej. 12' },
    },

    // --- CERVICAL ---
    ...['Spurling', 'Distracción Cervical', 'ULNT (Tensión neural)', 'Test de Arteria Vertebral'].map(
      (label, i) => ({
        testKey: `cervical_ort_${i + 1}`,
        region: 'cervical' as const,
        category: 'Pruebas Cervicales',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),

    // --- CADERA ---
    ...['FABER (Patrick)', 'Test de Thomas', 'Trendelenburg', 'FADIR (Pinzamiento)'].map(
      (label, i) => ({
        testKey: `cadera_ort_${i + 1}`,
        region: 'cadera' as const,
        category: 'Pruebas de Cadera',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),

    // --- TOBILLO / PIE ---
    ...['Cajón Anterior de Tobillo', 'Inclinación Talar (Bostezo)', 'Test de Thompson (Aquiles)'].map(
      (label, i) => ({
        testKey: `tobillo_ort_${i + 1}`,
        region: 'tobillo' as const,
        category: 'Estabilidad y Tendón',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),
    {
      testKey: 'tobillo_figura_8',
      region: 'tobillo',
      category: 'Edema Comparativo',
      label: 'Perimetría Figura en 8',
      kind: 'bilateral',
      supportsLaterality: false,
      config: { unit: 'cm' },
    },

    // --- CODO / MUÑECA ---
    ...['Cozen (Epicondilitis)', 'Mill', 'Phalen', 'Tinel (Túnel carpiano)', 'Finkelstein'].map(
      (label, i) => ({
        testKey: `codo_muneca_ort_${i + 1}`,
        region: 'codo_muneca' as const,
        category: 'Pruebas Ortopédicas',
        label,
        kind: 'binary' as const,
        supportsLaterality: true,
        config: {},
      }),
    ),
    {
      testKey: 'muneca_dinamometria',
      region: 'codo_muneca',
      category: 'Fuerza Comparativa',
      label: 'Fuerza de agarre (Dinamómetro)',
      kind: 'bilateral',
      supportsLaterality: false,
      config: { unit: 'kg' },
    },

    // --- NEUROLÓGICO ---
    ...['ROT Bicipital (C5–C6)', 'ROT Tricipital (C7)', 'ROT Rotuliano (L3–L4)', 'ROT Aquíleo (S1)'].map(
      (label, i) => ({
        testKey: `neuro_rot_${i + 1}`,
        region: 'neuro' as const,
        category: 'Reflejos Osteotendinosos (ROT)',
        label,
        kind: 'scale' as const,
        supportsLaterality: true,
        config: { options: ['0', '1+', '2+ (Normal)', '3+', '4+ (Clonus)'] },
      }),
    ),
    {
      testKey: 'neuro_ashworth',
      region: 'neuro',
      category: 'Tono y Espasticidad',
      label: 'Escala de Ashworth Modificada',
      kind: 'scale',
      supportsLaterality: true,
      config: { options: ['0', '1', '1+', '2', '3', '4'] },
    },
    {
      testKey: 'neuro_babinski',
      region: 'neuro',
      category: 'Signos Piramidales',
      label: 'Signo de Babinski',
      kind: 'binary',
      supportsLaterality: true,
      config: {},
    },

    // --- FUNCIONAL / ESCALAS ---
    {
      testKey: 'func_tug',
      region: 'funcional',
      category: 'Desempeño Funcional',
      label: 'Timed Up & Go (TUG)',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: 'seg', placeholder: 'Ej. 10.5' },
    },
    {
      testKey: 'func_sts_5x',
      region: 'funcional',
      category: 'Desempeño Funcional',
      label: 'Sit-to-Stand 5 repeticiones',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: 'seg', placeholder: 'Ej. 11.2' },
    },
    {
      testKey: 'func_equilibrio_monopodal',
      region: 'funcional',
      category: 'Desempeño Funcional',
      label: 'Equilibrio monopodal',
      kind: 'bilateral',
      supportsLaterality: false,
      config: { unit: 'seg' },
    },
    {
      testKey: 'func_godet',
      region: 'funcional',
      category: 'Escalas Clínicas',
      label: 'Signo de Godet (Edema)',
      kind: 'scale',
      supportsLaterality: true,
      config: { options: ['0', '1+', '2+', '3+', '4+'] },
    },
    {
      testKey: 'func_oswestry',
      region: 'funcional',
      category: 'Escalas Clínicas',
      label: 'Índice de Oswestry (ODI)',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: '%', placeholder: '0–100' },
    },
    {
      testKey: 'func_quickdash',
      region: 'funcional',
      category: 'Escalas Clínicas',
      label: 'QuickDASH (Miembro superior)',
      kind: 'metric',
      supportsLaterality: false,
      config: { unit: '%', placeholder: '0–100' },
    },
  ];

  return rows.map((row, idx) => ({
    ...row,
    id: `def-${row.testKey}`,
    sortOrder: idx + 1,
    isActive: true,
  }));
}
