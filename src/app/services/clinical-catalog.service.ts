import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { CLINICAL_CATALOG_REPOSITORY } from '../core/repositories/clinical-catalog.repository';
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
  | { ok: false; reason: 'empty' | 'offline' }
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

  private readonly auth = inject(AuthService);
  private readonly notifications = inject(ErrorNotificationService);
  private readonly repo = inject(CLINICAL_CATALOG_REPOSITORY, { optional: true });
  private hydratedFromRemote = false;

  constructor() {
    effect(() => {
      if (environment.useSupabase) return;
      const snapshot = this.items();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignorar errores de cuota/privacidad en entornos restringidos
      }
    });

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
        this.items.set(remote);
        return;
      }

      if (this.auth.role() === 'admin') {
        const defaults = createInitialClinicalCatalogItems().map((item) => ({
          category: item.category,
          label: item.label,
          normalizedLabel: normalizeCatalogLabel(item.label),
          isFrequent: item.isFrequent,
          isActive: item.isActive,
        }));
        const seeded = await this.repo.seedDefaults(defaults);
        if (seeded.length > 0) {
          this.items.set(seeded);
        }
      }
    } catch (err) {
      this.hydratedFromRemote = false;
      this.notifySyncError(err, 'No se pudieron sincronizar los catálogos clínicos.');
    }
  }

  private get canSyncRemote(): boolean {
    return Boolean(environment.useSupabase && this.repo && this.auth.user());
  }

  private notifySyncError(err: unknown, fallback: string): void {
    this.notifications.notify({
      title: 'Error de sincronización de catálogos',
      message: toFriendlyNetworkError(err, fallback),
      isChunkError: false,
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

    const tempId = `cat-${category}-${Date.now()}`;
    const newItem: ClinicalCatalogItem = {
      id: tempId,
      category,
      label: cleanLabel,
      isFrequent,
      isActive: true,
    };

    const previous = this.items();
    this.items.update((list) => [newItem, ...list]);

    if (this.canSyncRemote && this.repo) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.items.set(previous);
        this.notifySyncError(null, 'Sin conexión a internet para guardar el término.');
        return { ok: false, reason: 'offline' };
      }

      void this.repo
        .createItem({
          category,
          label: cleanLabel,
          normalizedLabel: norm,
          isFrequent,
        })
        .then((saved) => {
          this.items.update((list) =>
            list.map((i) => (i.id === tempId ? saved : i)),
          );
        })
        .catch((err) => {
          this.items.set(previous);
          this.notifySyncError(err, 'No se pudo guardar el término en el servidor.');
        });
    }

    return { ok: true, item: newItem };
  }

  toggleFrequent(id: string): void {
    const target = this.items().find((i) => i.id === id);
    if (!target) return;
    const nextValue = !target.isFrequent;
    const previous = this.items();

    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, isFrequent: nextValue } : item,
      ),
    );

    if (this.canSyncRemote && this.repo) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.items.set(previous);
        this.notifySyncError(null, 'Sin conexión a internet para actualizar el catálogo.');
        return;
      }

      void this.repo.updateItem(id, { isFrequent: nextValue }).catch((err) => {
        this.items.set(previous);
        this.notifySyncError(err, 'No se pudo actualizar el chip rápido.');
      });
    }
  }

  toggleActive(id: string): void {
    const target = this.items().find((i) => i.id === id);
    if (!target) return;
    const nextValue = !target.isActive;
    const previous = this.items();

    this.items.update((list) =>
      list.map((item) =>
        item.id === id ? { ...item, isActive: nextValue } : item,
      ),
    );

    if (this.canSyncRemote && this.repo) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.items.set(previous);
        this.notifySyncError(null, 'Sin conexión a internet para actualizar el catálogo.');
        return;
      }

      void this.repo.updateItem(id, { isActive: nextValue }).catch((err) => {
        this.items.set(previous);
        this.notifySyncError(err, 'No se pudo cambiar el estado del término.');
      });
    }
  }

  reactivateItem(id: string, isFrequent?: boolean): void {
    const target = this.items().find((i) => i.id === id);
    if (!target) return;
    const nextFrequent = isFrequent ?? target.isFrequent;
    const previous = this.items();

    this.items.update((list) =>
      list.map((item) =>
        item.id === id
          ? { ...item, isActive: true, isFrequent: nextFrequent }
          : item,
      ),
    );

    if (this.canSyncRemote && this.repo) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.items.set(previous);
        this.notifySyncError(null, 'Sin conexión a internet para reactivar el término.');
        return;
      }

      void this.repo
        .updateItem(id, { isActive: true, isFrequent: nextFrequent })
        .catch((err) => {
          this.items.set(previous);
          this.notifySyncError(err, 'No se pudo reactivar el término.');
        });
    }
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

    const previous = this.items();
    this.items.update((list) =>
      list.map((item) => (item.id === id ? { ...item, label: clean } : item)),
    );

    if (this.canSyncRemote && this.repo) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.items.set(previous);
        return { ok: false, error: 'Sin conexión a internet. Verifica tu conexión.' };
      }

      void this.repo
        .updateItem(id, { label: clean, normalizedLabel: norm })
        .catch((err) => {
          this.items.set(previous);
          this.notifySyncError(err, 'No se pudo renombrar el término.');
        });
    }

    return { ok: true };
  }
}
