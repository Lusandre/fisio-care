import { Injectable, computed, signal } from '@angular/core';

export type ReferralSourceType = 'doctor' | 'patient' | 'social_media' | 'other';

export interface ReferralSource {
  id: string;
  name: string;
  type: ReferralSourceType;
  specialty?: string;
  phone?: string;
  isActive: boolean;
}

const INITIAL_REFERRAL_SOURCES: ReferralSource[] = [
  {
    id: 'ref-base-particular',
    name: 'Particular / Sin referencia',
    type: 'other',
    isActive: true,
  },
  {
    id: 'ref-base-instagram',
    name: 'Instagram / Redes sociales',
    type: 'social_media',
    isActive: true,
  },
  {
    id: 'ref-base-paciente',
    name: 'Recomendación de otro paciente',
    type: 'patient',
    isActive: true,
  },
  {
    id: 'ref-doc-1',
    name: 'Dr. Carlos Pérez',
    type: 'doctor',
    specialty: 'Traumatología',
    isActive: true,
  },
  {
    id: 'ref-doc-2',
    name: 'Dra. María Gómez',
    type: 'doctor',
    specialty: 'Fisiatría',
    isActive: true,
  },
  {
    id: 'ref-doc-3',
    name: 'Dr. Luis Rodríguez',
    type: 'doctor',
    specialty: 'Neurocirugía',
    isActive: true,
  },
  {
    id: 'ref-doc-4',
    name: 'Dr. Luis Herrera',
    type: 'doctor',
    specialty: 'Traumatología',
    isActive: true,
  },
  {
    id: 'ref-doc-5',
    name: 'Dra. Carmen Silva',
    type: 'doctor',
    specialty: 'Reumatología',
    isActive: true,
  },
];

const BASE_TYPE_ORDER: Record<ReferralSourceType, number> = {
  other: 0,
  social_media: 1,
  patient: 2,
  doctor: 3,
};

export function normalizeReferralText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(?:dr\.?|dra\.?|lic\.?|ft\.?)\s+/i, '')
    .replace(/\s+/g, ' ');
}

@Injectable({
  providedIn: 'root',
})
export class ReferralSourceService {
  private readonly _sources = signal<ReferralSource[]>(INITIAL_REFERRAL_SOURCES);
  readonly sources = this._sources.asReadonly();

  readonly activeSources = computed(() =>
    this._sources()
      .filter((source) => source.isActive)
      .slice()
      .sort((a, b) => BASE_TYPE_ORDER[a.type] - BASE_TYPE_ORDER[b.type]),
  );

  addReferralSource(
    name: string,
    type: ReferralSourceType = 'doctor',
    specialty?: string,
  ): ReferralSource {
    const cleanName = name.trim();
    const normalizedTarget = normalizeReferralText(cleanName);

    const existing = this._sources().find(
      (item) => normalizeReferralText(item.name) === normalizedTarget,
    );
    if (existing) {
      return existing;
    }

    const newSource: ReferralSource = {
      id: crypto.randomUUID(),
      name: cleanName,
      type,
      specialty: specialty?.trim() || undefined,
      isActive: true,
    };

    this._sources.update((list) => [...list, newSource]);
    return newSource;
  }
}
