import { Injectable, computed, effect, signal } from '@angular/core';
import {
  AGGRAVATING_CHIPS,
  FUNCTIONAL_LIMITATION_CHIPS,
  MITIGATING_CHIPS,
  PERSONAL_HISTORY_CHIPS,
} from '../features/initial-evaluation/initial-evaluation.models';

export type ClinicalCatalogCategory =
  | 'agravante'
  | 'mitigante'
  | 'antecedente'
  | 'limitacion'
  | 'farmacologico'
  | 'paraclinico'
  | 'marcha_postura'
  | 'palpacion'
  | 'neurologico';

export interface ClinicalCatalogItem {
  id: string;
  category: ClinicalCatalogCategory;
  label: string;
  isFrequent: boolean;
  isActive: boolean;
}

export interface ClinicalCatalogCategoryMeta {
  id: ClinicalCatalogCategory;
  label: string;
  description: string;
}

export const CLINICAL_CATALOG_CATEGORIES: readonly ClinicalCatalogCategoryMeta[] = [
  { id: 'antecedente', label: 'Antecedentes', description: 'Antecedentes personales y comorbilidades' },
  { id: 'farmacologico', label: 'Fármacos', description: 'Medicación habitual y analgésicos' },
  { id: 'agravante', label: 'Agravantes', description: 'Factores que aumentan la sintomatología' },
  { id: 'mitigante', label: 'Mitigantes', description: 'Factores que alivian el dolor' },
  { id: 'limitacion', label: 'Limitaciones', description: 'Actividades funcionales restringidas' },
  { id: 'paraclinico', label: 'Paraclínicos', description: 'Estudios de imagen e informes médicos' },
  { id: 'marcha_postura', label: 'Marcha/Postura', description: 'Alteraciones posturales y de marcha' },
  { id: 'palpacion', label: 'Palpación', description: 'Hallazgos tisulares y articulares' },
  { id: 'neurologico', label: 'Neurológico', description: 'Reflejos, sensibilidad y pruebas neurales' },
];

export type AddCatalogItemResult =
  | { ok: true; item: ClinicalCatalogItem }
  | { ok: false; reason: 'empty' }
  | { ok: false; reason: 'duplicate_active' | 'duplicate_inactive'; existingItem: ClinicalCatalogItem };

const STORAGE_KEY = 'fisio_clinical_catalogs_v1';

export function normalizeCatalogLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function buildSeedGroup(
  category: ClinicalCatalogCategory,
  frequentLabels: readonly string[],
  allLabels: readonly string[],
): ClinicalCatalogItem[] {
  const frequentSet = new Set(frequentLabels.map((l) => normalizeCatalogLabel(l)));
  const seen = new Set<string>();
  const result: ClinicalCatalogItem[] = [];
  let index = 1;

  for (const rawLabel of [...frequentLabels, ...allLabels]) {
    const label = rawLabel.trim();
    const norm = normalizeCatalogLabel(label);
    if (!label || seen.has(norm)) continue;
    seen.add(norm);
    result.push({
      id: `cat-${category}-${index++}`,
      category,
      label,
      isFrequent: frequentSet.has(norm),
      isActive: true,
    });
  }

  return result;
}

function createInitialClinicalCatalogItems(): ClinicalCatalogItem[] {
  return [
    ...buildSeedGroup('antecedente', PERSONAL_HISTORY_CHIPS, [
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
    ]),
    ...buildSeedGroup(
      'farmacologico',
      ['AINEs', 'Analgésicos', 'Relajantes musculares', 'Anticoagulantes', 'Corticoides'],
      [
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
      ],
    ),
    ...buildSeedGroup('agravante', [...AGGRAVATING_CHIPS, 'Movimientos repetitivos'], [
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
    ]),
    ...buildSeedGroup('mitigante', [...MITIGATING_CHIPS, 'Estiramientos suaves'], [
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
    ]),
    ...buildSeedGroup('limitacion', FUNCTIONAL_LIMITATION_CHIPS, [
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
    ]),
    ...buildSeedGroup('paraclinico', ['RX', 'RMN', 'Ecografía', 'TAC', 'Electromiografía'], [
      'Ecografía musculoesquelética',
      'Artro-RMN',
      'Densitometría ósea',
      'Gammagrafía ósea',
      'Estudio de conducción nerviosa',
      'Doppler venoso / arterial',
      'Perfil reumático / Laboratorio',
      'Informe traumatológico',
      'Informe quirúrgico / Protocolo operatorio',
    ]),
    ...buildSeedGroup(
      'marcha_postura',
      ['Marcha antálgica', 'Antepulsión de hombros', 'Escoliosis', 'Rectificación cervical', 'Hipercifosis'],
      [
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
      ],
    ),
    ...buildSeedGroup(
      'palpacion',
      ['Contractura muscular', 'Puntos gatillo', 'Edema / Inflamación', 'Dolor puntual', 'Aumento de temperatura'],
      [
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
      ],
    ),
    ...buildSeedGroup(
      'neurologico',
      ['ROT conservados', 'ROT alterados', 'Déficit sensitivo', 'Déficit motor', 'Lasègue', 'Spurling'],
      [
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
      ],
    ),
  ];
}

@Injectable({
  providedIn: 'root',
})
export class ClinicalCatalogService {
  readonly categories = CLINICAL_CATALOG_CATEGORIES;
  readonly items = signal<ClinicalCatalogItem[]>(this.loadInitialItems());

  readonly antecedenteFrequent = this.buildFrequentComputed('antecedente');
  readonly antecedenteCatalog = this.buildAllComputed('antecedente');
  readonly farmacologicoFrequent = this.buildFrequentComputed('farmacologico');
  readonly farmacologicoCatalog = this.buildAllComputed('farmacologico');
  readonly aggravatingFrequent = this.buildFrequentComputed('agravante');
  readonly aggravatingCatalog = this.buildAllComputed('agravante');
  readonly mitigatingFrequent = this.buildFrequentComputed('mitigante');
  readonly mitigatingCatalog = this.buildAllComputed('mitigante');
  readonly limitacionFrequent = this.buildFrequentComputed('limitacion');
  readonly limitacionCatalog = this.buildAllComputed('limitacion');
  readonly paraclinicoFrequent = this.buildFrequentComputed('paraclinico');
  readonly paraclinicoCatalog = this.buildAllComputed('paraclinico');
  readonly marchaPosturaFrequent = this.buildFrequentComputed('marcha_postura');
  readonly marchaPosturaCatalog = this.buildAllComputed('marcha_postura');
  readonly palpacionFrequent = this.buildFrequentComputed('palpacion');
  readonly palpacionCatalog = this.buildAllComputed('palpacion');
  readonly neurologicoFrequent = this.buildFrequentComputed('neurologico');
  readonly neurologicoCatalog = this.buildAllComputed('neurologico');

  readonly activeCountByCategory = computed<Record<ClinicalCatalogCategory, number>>(() => {
    const counts: Record<ClinicalCatalogCategory, number> = {
      antecedente: 0,
      farmacologico: 0,
      agravante: 0,
      mitigante: 0,
      limitacion: 0,
      paraclinico: 0,
      marcha_postura: 0,
      palpacion: 0,
      neurologico: 0,
    };
    for (const item of this.items()) {
      if (item.isActive) {
        counts[item.category]++;
      }
    }
    return counts;
  });

  constructor() {
    effect(() => {
      const snapshot = this.items();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de cuota/privacidad en entornos restringidos
      }
    });
  }

  private buildFrequentComputed(category: ClinicalCatalogCategory) {
    return computed(() =>
      this.items()
        .filter((i) => i.category === category && i.isActive && i.isFrequent)
        .map((i) => i.label),
    );
  }

  private buildAllComputed(category: ClinicalCatalogCategory) {
    return computed(() =>
      this.items()
        .filter((i) => i.category === category && i.isActive)
        .map((i) => i.label),
    );
  }

  private loadInitialItems(): ClinicalCatalogItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ClinicalCatalogItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback a catálogo inicial
    }
    return createInitialClinicalCatalogItems();
  }

  addItem(
    category: ClinicalCatalogCategory,
    label: string,
    isFrequent = false,
  ): AddCatalogItemResult {
    const cleanLabel = label.trim().replace(/\s+/g, ' ');
    if (!cleanLabel) {
      return { ok: false, reason: 'empty' };
    }

    const norm = normalizeCatalogLabel(cleanLabel);
    const existing = this.items().find(
      (i) => i.category === category && normalizeCatalogLabel(i.label) === norm,
    );

    if (existing) {
      return {
        ok: false,
        reason: existing.isActive ? 'duplicate_active' : 'duplicate_inactive',
        existingItem: existing,
      };
    }

    const newItem: ClinicalCatalogItem = {
      id: `cat-${category}-${Date.now()}`,
      category,
      label: cleanLabel,
      isFrequent,
      isActive: true,
    };

    this.items.update((list) => [newItem, ...list]);
    return { ok: true, item: newItem };
  }

  toggleFrequent(id: string): void {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, isFrequent: !item.isFrequent } : item,
      ),
    );
  }

  toggleActive(id: string): void {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, isActive: !item.isActive } : item,
      ),
    );
  }

  reactivateItem(id: string, isFrequent?: boolean): void {
    this.items.update((list) =>
      list.map((item) =>
        item.id === id
          ? { ...item, isActive: true, isFrequent: isFrequent ?? item.isFrequent }
          : item,
      ),
    );
  }

  updateLabel(id: string, newLabel: string): { ok: boolean; error?: string } {
    const clean = newLabel.trim().replace(/\s+/g, ' ');
    if (!clean) {
      return { ok: false, error: 'El nombre no puede estar vacío.' };
    }

    const target = this.items().find((i) => i.id === id);
    if (!target) {
      return { ok: false, error: 'Término no encontrado.' };
    }

    const norm = normalizeCatalogLabel(clean);
    const duplicate = this.items().some(
      (i) =>
        i.id !== id &&
        i.category === target.category &&
        normalizeCatalogLabel(i.label) === norm,
    );

    if (duplicate) {
      return { ok: false, error: 'Ya existe otro término igual en esta categoría.' };
    }

    this.items.update((list) =>
      list.map((item) => (item.id === id ? { ...item, label: clean } : item)),
    );
    return { ok: true };
  }
}
