export type ServicePriceCategory = 'sesion' | 'adicional';

export type SystemServicePriceKey =
  | 'sesiones-fisioterapia'
  | 'ondas-choque'
  | 'tecarterapia'
  | 'laser-alta'
  | 'puncion-seca';

export interface ServicePrice {
  id: string;
  serviceKey: SystemServicePriceKey | string | null;
  name: string;
  category: ServicePriceCategory;
  description: string;
  priceUsd: number;
  isSeparateFromConventional: boolean;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CreateServicePriceDto {
  name: string;
  category: ServicePriceCategory;
  description: string;
  priceUsd: number;
  isSeparateFromConventional: boolean;
  isActive: boolean;
}

export interface UpdateServicePriceDto {
  name: string;
  category: ServicePriceCategory;
  description: string;
  priceUsd: number;
  isSeparateFromConventional: boolean;
  isActive: boolean;
}

export const DEFAULT_SERVICE_PRICES: readonly ServicePrice[] = [
  {
    id: 'sys-sesiones-fisioterapia',
    serviceKey: 'sesiones-fisioterapia',
    name: 'Sesión de Fisioterapia',
    category: 'sesion',
    description: 'Sesión convencional de fisioterapia y rehabilitación.',
    priceUsd: 30,
    isSeparateFromConventional: false,
    isSystem: true,
    isActive: true,
    sortOrder: 1,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'sys-ondas-choque',
    serviceKey: 'ondas-choque',
    name: 'Ondas de Choque',
    category: 'adicional',
    description: 'Aplicación de Onda de Choque.',
    priceUsd: 80,
    isSeparateFromConventional: true,
    isSystem: true,
    isActive: true,
    sortOrder: 2,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'sys-tecarterapia',
    serviceKey: 'tecarterapia',
    name: 'Tecarterapia (Radiofrecuencia Selectiva)',
    category: 'adicional',
    description: 'Aplicación de Tecarterapia Radiofrecuencia Selectiva.',
    priceUsd: 50,
    isSeparateFromConventional: true,
    isSystem: true,
    isActive: true,
    sortOrder: 3,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'sys-laser-alta',
    serviceKey: 'laser-alta',
    name: 'Láser de Alta Potencia',
    category: 'adicional',
    description: 'Aplicación de Láser de Alta Potencia.',
    priceUsd: 40,
    isSeparateFromConventional: true,
    isSystem: true,
    isActive: true,
    sortOrder: 4,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
  {
    id: 'sys-puncion-seca',
    serviceKey: 'puncion-seca',
    name: 'Punción Seca',
    category: 'adicional',
    description: 'Aplicación de Punción Seca.',
    priceUsd: 35,
    isSeparateFromConventional: true,
    isSystem: true,
    isActive: true,
    sortOrder: 5,
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
];
